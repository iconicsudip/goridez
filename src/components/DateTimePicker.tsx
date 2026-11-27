'use client';

/**
 * Custom separate Date & Time pickers for GoRidez (replaces Ant Design DatePicker).
 *
 * Exports:
 *  - `DateTimePicker`      — single date + separate time slot selector
 *  - `DateTimeRangePicker` — Pickup (date + time) & Return (date + time)
 *
 * Popovers render via portal into `#datepicker-root` (fixed, viewport-clamped, auto-flipping)
 * so they never clip inside sidebars, modals, or narrow mobile viewports.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';

/* ─────────────────────────── Date Utilities ─────────────────────────── */

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function isSameDay(a: Date | null, b: Date | null): boolean {
  if (!a || !b) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function isBeforeDay(a: Date, b: Date): boolean {
  return startOfDay(a).getTime() < startOfDay(b).getTime();
}

function isBetweenDays(d: Date, start: Date | null, end: Date | null): boolean {
  if (!start || !end) return false;
  const t = startOfDay(d).getTime();
  const s = startOfDay(start).getTime();
  const e = startOfDay(end).getTime();
  return t > s && t < e;
}

function formatDateLabel(d: Date | null, includeYear = true): string {
  if (!d) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const mon = MONTHS_SHORT[d.getMonth()];
  return includeYear ? `${day} ${mon} ${d.getFullYear()}` : `${day} ${mon}`;
}

function formatTime12(hours24: number, minutes: number): string {
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const h12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const mm = String(minutes).padStart(2, '0');
  return `${h12}:${mm} ${period}`;
}

function formatTimeLabel(d: Date | null): string {
  if (!d) return '';
  return formatTime12(d.getHours(), d.getMinutes());
}

function roundUpToStep(date: Date, stepMin: number): Date {
  const d = new Date(date.getTime());
  d.setSeconds(0, 0);
  const mins = d.getMinutes();
  const remainder = mins % stepMin;
  if (remainder !== 0) {
    d.setMinutes(mins + (stepMin - remainder));
  }
  return d;
}

interface TimeSlot {
  hours: number;
  minutes: number;
  totalMinutes: number;
  label: string;
}

const TIME_GROUPS: { title: string; startMin: number; endMin: number }[] = [
  { title: 'Morning', startMin: 6 * 60, endMin: 12 * 60 },
  { title: 'Afternoon', startMin: 12 * 60, endMin: 18 * 60 },
  { title: 'Evening', startMin: 18 * 60, endMin: 24 * 60 },
  { title: 'Late Night', startMin: 0, endMin: 6 * 60 },
];

function buildTimeSlots(stepMin: number): TimeSlot[] {
  const slots: TimeSlot[] = [];
  for (let total = 0; total < 24 * 60; total += stepMin) {
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    slots.push({
      hours,
      minutes,
      totalMinutes: total,
      label: formatTime12(hours, minutes),
    });
  }
  return slots;
}

/* ─────────────────────────── Floating Portal ─────────────────────────── */

interface PopoverPortalProps {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  width: number;
  estimatedHeight: number;
  children: ReactNode;
}

function PopoverPortal({
  open,
  anchorRef,
  onClose,
  width,
  estimatedHeight,
  children,
}: PopoverPortalProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; maxWidth: number } | null>(null);

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const effectiveWidth = Math.min(width, vw - margin * 2);

    // Clamp horizontally within viewport
    let left = rect.left;
    if (left + effectiveWidth > vw - margin) {
      left = Math.max(margin, rect.right - effectiveWidth);
    }
    if (left + effectiveWidth > vw - margin) {
      left = Math.max(margin, vw - effectiveWidth - margin);
    }
    if (left < margin) left = margin;

    // Open below by default; flip above if bottom overflows and more space exists above
    const popHeight = popoverRef.current?.offsetHeight || estimatedHeight;
    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    let top = rect.bottom + 6;
    if (spaceBelow < popHeight && spaceAbove > spaceBelow) {
      top = Math.max(margin, rect.top - popHeight - 6);
    } else if (top + popHeight > vh - margin) {
      top = Math.max(margin, vh - popHeight - margin);
    }

    setPos({ top, left, maxWidth: effectiveWidth });
  }, [anchorRef, width, estimatedHeight]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (popoverRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleReposition = () => updatePosition();

    document.addEventListener('pointerdown', handleOutside, true);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('pointerdown', handleOutside, true);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, anchorRef, onClose, updatePosition]);

  if (!open || typeof document === 'undefined') return null;

  const portalRoot = document.getElementById('datepicker-root') || document.body;

  return createPortal(
    <div
      ref={popoverRef}
      role="dialog"
      className="fixed z-[9999] overflow-hidden rounded-2xl border border-[#DFD2C3] bg-[#FFFDF9] shadow-[0_24px_56px_-14px_rgba(37,9,3,0.32)] ring-1 ring-[#C89D5C]/25 animate-[fadeUp_160ms_ease-out_both]"
      style={{
        top: pos?.top ?? -9999,
        left: pos?.left ?? -9999,
        width: pos?.maxWidth ?? width,
        visibility: pos ? 'visible' : 'hidden',
      }}
    >
      {children}
    </div>,
    portalRoot,
  );
}

/* ─────────────────────────── Calendar Panel ─────────────────────────── */

interface CalendarPanelProps {
  selectedDate: Date | null;
  rangeStart?: Date | null;
  rangeEnd?: Date | null;
  minDate: Date;
  onSelectDate: (day: Date) => void;
  allowClear?: boolean;
  onClear?: () => void;
  headerTitle?: string;
}

function CalendarPanel({
  selectedDate,
  rangeStart,
  rangeEnd,
  minDate,
  onSelectDate,
  allowClear,
  onClear,
  headerTitle,
}: CalendarPanelProps) {
  const initialRef = selectedDate || rangeStart || minDate;
  const [viewYear, setViewYear] = useState(initialRef.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialRef.getMonth());

  const today = useMemo(() => startOfDay(new Date()), []);
  const minDay = useMemo(() => startOfDay(minDate), [minDate]);

  const canGoPrev =
    viewYear > minDay.getFullYear() ||
    (viewYear === minDay.getFullYear() && viewMonth > minDay.getMonth());

  const goPrevMonth = () => {
    if (!canGoPrev) return;
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const cells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startOffset = firstOfMonth.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const grid: (Date | null)[] = [];

    for (let i = 0; i < startOffset; i++) grid.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      grid.push(new Date(viewYear, viewMonth, day));
    }
    while (grid.length % 7 !== 0) grid.push(null);
    return grid;
  }, [viewYear, viewMonth]);

  const canSelectToday = !isBeforeDay(today, minDay);

  return (
    <div className="p-3.5 select-none">
      {headerTitle && (
        <div className="mb-2 flex items-center justify-between border-b border-[#EFE6D8] pb-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#8C6D53]">
            {headerTitle}
          </span>
        </div>
      )}

      {/* Month header */}
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={goPrevMonth}
          disabled={!canGoPrev}
          aria-label="Previous month"
          className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
            canGoPrev
              ? 'cursor-pointer border-[#E7DFD5] bg-[#FAF6F0] text-[#551A0C] hover:border-[#C89D5C] hover:bg-[#551A0C] hover:text-[#DFB574]'
              : 'cursor-not-allowed border-transparent bg-transparent text-[#8C6D53]/30'
          }`}
        >
          <ChevronLeft size={15} />
        </button>

        <span className="font-heading text-sm font-black tracking-tight text-[#250903]">
          {MONTHS_FULL[viewMonth]} {viewYear}
        </span>

        <button
          type="button"
          onClick={goNextMonth}
          aria-label="Next month"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E7DFD5] bg-[#FAF6F0] text-[#551A0C] transition-colors hover:border-[#C89D5C] hover:bg-[#551A0C] hover:text-[#DFB574]"
        >
          <ChevronRight size={15} />
        </button>
      </div>

      {/* Weekday headers */}
      <div className="mb-1.5 grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((wd) => (
          <span
            key={wd}
            className="py-1 text-[10px] font-bold uppercase tracking-wider text-[#8C6D53]"
          >
            {wd}
          </span>
        ))}
      </div>

      {/* Days grid */}
      <div className="grid grid-cols-7 gap-1">
        {cells.map((day, idx) => {
          if (!day) {
            return <span key={`empty-${idx}`} className="h-9" />;
          }

          const disabled = isBeforeDay(day, minDay);
          const isSelected = isSameDay(day, selectedDate);
          const isRangeStart = isSameDay(day, rangeStart ?? null);
          const isRangeEnd = isSameDay(day, rangeEnd ?? null);
          const isEndpoint = isSelected || isRangeStart || isRangeEnd;
          const inRange = isBetweenDays(day, rangeStart ?? null, rangeEnd ?? null);
          const isToday = isSameDay(day, today);

          return (
            <button
              key={day.getTime()}
              type="button"
              disabled={disabled}
              onClick={() => onSelectDate(day)}
              className={`relative flex h-9 w-full items-center justify-center rounded-lg text-xs font-semibold transition-all ${
                disabled
                  ? 'cursor-not-allowed text-[#8C6D53]/30 line-through decoration-[#8C6D53]/20'
                  : isEndpoint
                    ? 'cursor-pointer bg-[#551A0C] font-bold text-[#DFB574] shadow-sm shadow-[#551A0C]/30'
                    : inRange
                      ? 'cursor-pointer bg-[#F3E9D8] text-[#551A0C] hover:bg-[#EBDAC0]'
                      : 'cursor-pointer text-[#250903] hover:bg-[#FAF6F0] hover:text-[#551A0C]'
              } ${isToday && !isEndpoint ? 'ring-1 ring-[#C89D5C]' : ''}`}
            >
              {day.getDate()}
            </button>
          );
        })}
      </div>

      {/* Footer quick actions */}
      <div className="mt-3 flex items-center justify-between border-t border-[#EFE6D8] pt-2.5">
        <button
          type="button"
          disabled={!canSelectToday}
          onClick={() => {
            setViewYear(today.getFullYear());
            setViewMonth(today.getMonth());
            onSelectDate(today);
          }}
          className={`text-[11px] font-bold uppercase tracking-wider transition-colors ${
            canSelectToday
              ? 'cursor-pointer text-[#551A0C] hover:text-[#C89D5C]'
              : 'cursor-not-allowed text-[#8C6D53]/40'
          }`}
        >
          Today
        </button>

        {allowClear && onClear && (
          <button
            type="button"
            onClick={onClear}
            className="flex cursor-pointer items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#8C6D53] transition-colors hover:text-[#551A0C]"
          >
            <X size={12} /> Clear
          </button>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Time Slot Panel ─────────────────────────── */

interface TimePanelProps {
  selectedDate: Date | null;
  minDateTime: Date | null;
  minuteStep: number;
  onSelectTime: (hours: number, minutes: number) => void;
  headerTitle?: string;
}

function TimePanel({
  selectedDate,
  minDateTime,
  minuteStep,
  onSelectTime,
  headerTitle,
}: TimePanelProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const activeBtnRef = useRef<HTMLButtonElement | null>(null);

  const slots = useMemo(() => buildTimeSlots(minuteStep), [minuteStep]);

  // Determine minimum allowed minutes on the selected day
  const minMinutesToday = useMemo(() => {
    if (!minDateTime) return -1;
    const checkDay = selectedDate || new Date();
    if (isBeforeDay(checkDay, minDateTime)) return 24 * 60;
    if (isSameDay(checkDay, minDateTime)) {
      return minDateTime.getHours() * 60 + minDateTime.getMinutes();
    }
    return -1;
  }, [selectedDate, minDateTime]);

  const selectedTotalMin = selectedDate
    ? selectedDate.getHours() * 60 + Math.floor(selectedDate.getMinutes() / minuteStep) * minuteStep
    : -1;

  useEffect(() => {
    if (activeBtnRef.current && scrollRef.current) {
      activeBtnRef.current.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  return (
    <div className="flex flex-col select-none">
      <div className="flex items-center justify-between border-b border-[#EFE6D8] bg-[#FAF6F0]/70 px-3.5 py-2.5">
        <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#8C6D53]">
          <Clock size={12} className="text-[#C89D5C]" />
          {headerTitle || 'Select Time'}
        </span>
        {selectedDate && (
          <span className="text-[11px] font-bold text-[#551A0C]">
            {formatTimeLabel(selectedDate)}
          </span>
        )}
      </div>

      <div
        ref={scrollRef}
        className="max-h-[280px] space-y-3 overflow-y-auto p-3"
      >
        {TIME_GROUPS.map((group) => {
          const groupSlots = slots.filter(
            (s) => s.totalMinutes >= group.startMin && s.totalMinutes < group.endMin,
          );
          if (groupSlots.length === 0) return null;

          return (
            <div key={group.title}>
              <div className="mb-1.5 px-0.5 text-[9px] font-bold uppercase tracking-[0.2em] text-[#8C6D53]">
                {group.title}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {groupSlots.map((slot) => {
                  const disabled = slot.totalMinutes < minMinutesToday;
                  const isSelected = slot.totalMinutes === selectedTotalMin;

                  return (
                    <button
                      key={slot.totalMinutes}
                      ref={isSelected ? activeBtnRef : undefined}
                      type="button"
                      disabled={disabled}
                      onClick={() => onSelectTime(slot.hours, slot.minutes)}
                      className={`rounded-lg border px-2.5 py-2 text-center text-[11px] font-bold transition-all ${
                        disabled
                          ? 'cursor-not-allowed border-transparent bg-[#FAF6F0]/50 text-[#8C6D53]/35'
                          : isSelected
                            ? 'cursor-pointer border-[#551A0C] bg-[#551A0C] text-[#DFB574] shadow-xs'
                            : 'cursor-pointer border-[#EFE6D8] bg-white text-[#250903] hover:border-[#C89D5C] hover:bg-[#FAF6F0] hover:text-[#551A0C]'
                      }`}
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─────────────────────── Single Date & Time Picker ─────────────────────── */

export interface DateTimePickerProps {
  value: Date | null;
  onChange: (date: Date | null) => void;
  minDate?: Date;
  minuteStep?: number;
  datePlaceholder?: string;
  timePlaceholder?: string;
  allowClear?: boolean;
  compact?: boolean;
  theme?: 'light' | 'dark';
  className?: string;
}

export function DateTimePicker({
  value,
  onChange,
  minDate,
  minuteStep = 30,
  datePlaceholder = 'Select Date',
  timePlaceholder = 'Select Time',
  allowClear = false,
  compact = false,
  theme = 'light',
  className = '',
}: DateTimePickerProps) {
  const [openPanel, setOpenPanel] = useState<'date' | 'time' | null>(null);
  const dateBtnRef = useRef<HTMLButtonElement | null>(null);
  const timeBtnRef = useRef<HTMLButtonElement | null>(null);

  const effectiveMin = minDate ?? new Date();

  const handleSelectDate = (day: Date) => {
    const now = minDate ?? new Date();
    const next = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      value ? value.getHours() : Math.max(9, roundUpToStep(now, minuteStep).getHours()),
      value ? value.getMinutes() : 0,
      0,
      0,
    );
    if (next.getTime() < now.getTime()) {
      const bumped = roundUpToStep(now, minuteStep);
      next.setHours(bumped.getHours(), bumped.getMinutes(), 0, 0);
    }
    onChange(next);
    setOpenPanel(null);
  };

  const handleSelectTime = (hours: number, minutes: number) => {
    const now = minDate ?? new Date();
    const base = value ? new Date(value.getTime()) : new Date(now.getTime());
    base.setHours(hours, minutes, 0, 0);
    if (!value && base.getTime() < now.getTime()) {
      base.setDate(base.getDate() + 1);
    }
    onChange(base);
    setOpenPanel(null);
  };

  const btnPad = compact ? 'px-2.5 py-2 text-xs' : 'px-3 py-2.5 text-xs sm:text-[13px]';
  const dark = theme === 'dark';

  const singleTriggerCls = (active: boolean) =>
    `flex items-center justify-between gap-1.5 rounded-xl border text-left font-bold transition-all cursor-pointer ${btnPad} ${
      dark
        ? active
          ? 'border-[#DFB574] bg-[#170501] ring-2 ring-[#DFB574]/25 text-[#FAF6F0]'
          : 'border-[#C89D5C]/30 bg-[#170501]/90 text-[#FAF6F0] hover:border-[#DFB574]/70'
        : active
          ? 'border-[#C89D5C] bg-white ring-2 ring-[#C89D5C]/20 text-[#250903]'
          : 'border-[#E7DFD5] bg-white text-[#250903] hover:border-[#C89D5C]'
    }`;

  return (
    <div className={`grid grid-cols-[1.2fr_1fr] gap-2 w-full ${className}`}>
      {/* Separate Date Trigger */}
      <button
        ref={dateBtnRef}
        type="button"
        onClick={() => setOpenPanel((p) => (p === 'date' ? null : 'date'))}
        className={singleTriggerCls(openPanel === 'date')}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <Calendar size={14} className={`shrink-0 ${dark ? 'text-[#DFB574]' : 'text-[#C89D5C]'}`} />
          <span className={`truncate ${value ? (dark ? 'text-[#FAF6F0]' : 'text-[#250903]') : (dark ? 'font-medium text-[#FAF6F0]/45' : 'font-medium text-[#8C6D53]/70')}`}>
            {value ? formatDateLabel(value) : datePlaceholder}
          </span>
        </span>
        <ChevronDown
          size={13}
          className={`shrink-0 transition-transform ${dark ? 'text-[#C89D5C]' : 'text-[#8C6D53]'} ${openPanel === 'date' ? (dark ? 'rotate-180 text-[#DFB574]' : 'rotate-180 text-[#551A0C]') : ''}`}
        />
      </button>

      {/* Separate Time Trigger */}
      <button
        ref={timeBtnRef}
        type="button"
        onClick={() => setOpenPanel((p) => (p === 'time' ? null : 'time'))}
        className={singleTriggerCls(openPanel === 'time')}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <Clock size={14} className={`shrink-0 ${dark ? 'text-[#DFB574]' : 'text-[#C89D5C]'}`} />
          <span className={`truncate ${value ? (dark ? 'text-[#FAF6F0]' : 'text-[#250903]') : (dark ? 'font-medium text-[#FAF6F0]/45' : 'font-medium text-[#8C6D53]/70')}`}>
            {value ? formatTimeLabel(value) : timePlaceholder}
          </span>
        </span>
        <ChevronDown
          size={13}
          className={`shrink-0 transition-transform ${dark ? 'text-[#C89D5C]' : 'text-[#8C6D53]'} ${openPanel === 'time' ? (dark ? 'rotate-180 text-[#DFB574]' : 'rotate-180 text-[#551A0C]') : ''}`}
        />
      </button>

      {/* Date Calendar Popover */}
      <PopoverPortal
        open={openPanel === 'date'}
        anchorRef={dateBtnRef}
        onClose={() => setOpenPanel(null)}
        width={304}
        estimatedHeight={340}
      >
        <CalendarPanel
          selectedDate={value}
          minDate={effectiveMin}
          onSelectDate={handleSelectDate}
          allowClear={allowClear}
          onClear={() => { onChange(null); setOpenPanel(null); }}
          headerTitle="Select Date"
        />
      </PopoverPortal>

      {/* Time Slot Popover */}
      <PopoverPortal
        open={openPanel === 'time'}
        anchorRef={timeBtnRef}
        onClose={() => setOpenPanel(null)}
        width={256}
        estimatedHeight={320}
      >
        <TimePanel
          selectedDate={value}
          minDateTime={effectiveMin}
          minuteStep={minuteStep}
          onSelectTime={handleSelectTime}
          headerTitle="Select Time"
        />
      </PopoverPortal>
    </div>
  );
}

/* ─────────────────────── Date & Time Range Picker ─────────────────────── */

export interface DateTimeRangePickerProps {
  startDate: Date | null;
  endDate: Date | null;
  onChange: (start: Date | null, end: Date | null) => void;
  minDate?: Date;
  minDurationHours?: number;
  minuteStep?: number;
  startLabel?: string;
  endLabel?: string;
  layout?: 'stacked' | 'inline';
  compact?: boolean;
  allowClear?: boolean;
  theme?: 'light' | 'dark';
  className?: string;
}

type RangePanel = 'start-date' | 'start-time' | 'end-date' | 'end-time' | null;

export function DateTimeRangePicker({
  startDate,
  endDate,
  onChange,
  minDate,
  minDurationHours = 0,
  minuteStep = 30,
  startLabel = 'Pickup',
  endLabel = 'Return',
  layout = 'stacked',
  compact = false,
  allowClear = false,
  theme = 'light',
  className = '',
}: DateTimeRangePickerProps) {
  const [openPanel, setOpenPanel] = useState<RangePanel>(null);

  const startDateRef = useRef<HTMLButtonElement | null>(null);
  const startTimeRef = useRef<HTMLButtonElement | null>(null);
  const endDateRef = useRef<HTMLButtonElement | null>(null);
  const endTimeRef = useRef<HTMLButtonElement | null>(null);

  const effectiveMin = useMemo(() => minDate ?? new Date(), [minDate]);
  const minDurationMs = minDurationHours * 60 * 60 * 1000;

  const handleSelectStartDate = (day: Date) => {
    const now = minDate ?? new Date();
    const defaultTime = roundUpToStep(now, minuteStep);
    const nextStart = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      startDate ? startDate.getHours() : defaultTime.getHours(),
      startDate ? startDate.getMinutes() : defaultTime.getMinutes(),
      0,
      0,
    );
    if (nextStart.getTime() < now.getTime()) {
      nextStart.setHours(defaultTime.getHours(), defaultTime.getMinutes(), 0, 0);
    }

    let nextEnd = endDate ? new Date(endDate.getTime()) : null;
    const minEndMs = nextStart.getTime() + Math.max(minDurationMs, 30 * 60 * 1000);
    if (!nextEnd || nextEnd.getTime() < minEndMs) {
      const defaultGapHours = minDurationHours > 0 ? minDurationHours : 24;
      nextEnd = new Date(nextStart.getTime() + defaultGapHours * 60 * 60 * 1000);
    }

    onChange(nextStart, nextEnd);
    setOpenPanel(null);
  };

  const handleSelectStartTime = (hours: number, minutes: number) => {
    const now = minDate ?? new Date();
    const nextStart = startDate ? new Date(startDate.getTime()) : new Date(now.getTime());
    nextStart.setHours(hours, minutes, 0, 0);
    if (!startDate && nextStart.getTime() < now.getTime()) {
      nextStart.setDate(nextStart.getDate() + 1);
    }

    let nextEnd = endDate ? new Date(endDate.getTime()) : null;
    const minEndMs = nextStart.getTime() + Math.max(minDurationMs, 30 * 60 * 1000);
    if (!nextEnd || nextEnd.getTime() < minEndMs) {
      const defaultGapHours = minDurationHours > 0 ? minDurationHours : 24;
      nextEnd = new Date(nextStart.getTime() + defaultGapHours * 60 * 60 * 1000);
    }

    onChange(nextStart, nextEnd);
    setOpenPanel(null);
  };

  const handleSelectEndDate = (day: Date) => {
    const baseStart = startDate ?? roundUpToStep(minDate ?? new Date(), minuteStep);
    const nextEnd = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      endDate ? endDate.getHours() : baseStart.getHours(),
      endDate ? endDate.getMinutes() : baseStart.getMinutes(),
      0,
      0,
    );

    const minAllowedEnd = new Date(baseStart.getTime() + Math.max(minDurationMs, 30 * 60 * 1000));
    if (nextEnd.getTime() < minAllowedEnd.getTime()) {
      const bumped = roundUpToStep(minAllowedEnd, minuteStep);
      // If bumped pushes to the same day, apply time; otherwise enforce minAllowedEnd
      nextEnd.setTime(bumped.getTime());
    }

    onChange(baseStart, nextEnd);
    setOpenPanel(null);
  };

  const handleSelectEndTime = (hours: number, minutes: number) => {
    const baseStart = startDate ?? roundUpToStep(minDate ?? new Date(), minuteStep);
    const nextEnd = endDate ? new Date(endDate.getTime()) : new Date(baseStart.getTime());
    nextEnd.setHours(hours, minutes, 0, 0);

    const minAllowedEnd = baseStart.getTime() + Math.max(minDurationMs, 30 * 60 * 1000);
    if (nextEnd.getTime() < minAllowedEnd) {
      nextEnd.setDate(nextEnd.getDate() + 1);
    }

    onChange(baseStart, nextEnd);
    setOpenPanel(null);
  };

  const endMinDateTime = useMemo(() => {
    if (!startDate) return effectiveMin;
    return new Date(startDate.getTime() + Math.max(minDurationMs, minuteStep * 60 * 1000));
  }, [startDate, effectiveMin, minDurationMs, minuteStep]);

  const btnPad = compact ? 'px-2.5 py-2 text-[11px]' : 'px-3 py-2 text-xs';
  const dark = theme === 'dark';

  const triggerCls = (active: boolean) =>
    `flex items-center justify-between gap-1.5 rounded-xl border text-left font-bold transition-all cursor-pointer ${btnPad} ${
      dark
        ? active
          ? 'border-[#DFB574] bg-[#170501] ring-2 ring-[#DFB574]/25 text-[#FAF6F0]'
          : 'border-[#C89D5C]/30 bg-[#170501]/90 text-[#FAF6F0] hover:border-[#DFB574]/70'
        : active
          ? 'border-[#C89D5C] bg-white ring-2 ring-[#C89D5C]/20 text-[#250903]'
          : 'border-[#E7DFD5] bg-white text-[#250903] hover:border-[#C89D5C]'
    }`;

  const subLabelCls = dark
    ? 'text-[9px] font-bold uppercase tracking-[0.18em] text-[#C89D5C]'
    : 'text-[9px] font-bold uppercase tracking-[0.18em] text-[#8C6D53]';

  const iconCls = dark ? 'shrink-0 text-[#DFB574]' : 'shrink-0 text-[#C89D5C]';
  const valueTextCls = (hasVal: boolean) =>
    `truncate ${
      hasVal
        ? dark ? 'text-[#FAF6F0]' : 'text-[#250903]'
        : dark ? 'font-medium text-[#FAF6F0]/45' : 'font-medium text-[#8C6D53]/70'
    }`;
  const chevronCls = (active: boolean) =>
    `shrink-0 transition-transform ${dark ? 'text-[#C89D5C]' : 'text-[#8C6D53]'} ${
      active ? (dark ? 'rotate-180 text-[#DFB574]' : 'rotate-180 text-[#551A0C]') : ''
    }`;

  return (
    <div
      className={`grid gap-2.5 w-full ${
        layout === 'inline' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
      } ${className}`}
    >
      {/* ── Pickup Group (Separate Date + Time) ── */}
      <div className="flex flex-col gap-1">
        <span className={subLabelCls}>{startLabel}</span>
        <div className="grid grid-cols-[1.22fr_1fr] gap-1.5">
          <button
            ref={startDateRef}
            type="button"
            onClick={() => setOpenPanel((p) => (p === 'start-date' ? null : 'start-date'))}
            className={triggerCls(openPanel === 'start-date')}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <Calendar size={13} className={iconCls} />
              <span className={valueTextCls(!!startDate)}>
                {startDate ? formatDateLabel(startDate, !compact) : 'Date'}
              </span>
            </span>
            <ChevronDown size={12} className={chevronCls(openPanel === 'start-date')} />
          </button>

          <button
            ref={startTimeRef}
            type="button"
            onClick={() => setOpenPanel((p) => (p === 'start-time' ? null : 'start-time'))}
            className={triggerCls(openPanel === 'start-time')}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <Clock size={13} className={iconCls} />
              <span className={valueTextCls(!!startDate)}>
                {startDate ? formatTimeLabel(startDate) : 'Time'}
              </span>
            </span>
            <ChevronDown size={12} className={chevronCls(openPanel === 'start-time')} />
          </button>
        </div>
      </div>

      {/* ── Return Group (Separate Date + Time) ── */}
      <div className="flex flex-col gap-1">
        <span className={subLabelCls}>{endLabel}</span>
        <div className="grid grid-cols-[1.22fr_1fr] gap-1.5">
          <button
            ref={endDateRef}
            type="button"
            onClick={() => setOpenPanel((p) => (p === 'end-date' ? null : 'end-date'))}
            className={triggerCls(openPanel === 'end-date')}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <Calendar size={13} className={iconCls} />
              <span className={valueTextCls(!!endDate)}>
                {endDate ? formatDateLabel(endDate, !compact) : 'Date'}
              </span>
            </span>
            <ChevronDown size={12} className={chevronCls(openPanel === 'end-date')} />
          </button>

          <button
            ref={endTimeRef}
            type="button"
            onClick={() => setOpenPanel((p) => (p === 'end-time' ? null : 'end-time'))}
            className={triggerCls(openPanel === 'end-time')}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <Clock size={13} className={iconCls} />
              <span className={valueTextCls(!!endDate)}>
                {endDate ? formatTimeLabel(endDate) : 'Time'}
              </span>
            </span>
            <ChevronDown size={12} className={chevronCls(openPanel === 'end-time')} />
          </button>
        </div>
      </div>

      {/* ── Portaled Popovers ── */}
      <PopoverPortal
        open={openPanel === 'start-date'}
        anchorRef={startDateRef}
        onClose={() => setOpenPanel(null)}
        width={304}
        estimatedHeight={340}
      >
        <CalendarPanel
          selectedDate={startDate}
          rangeStart={startDate}
          rangeEnd={endDate}
          minDate={effectiveMin}
          onSelectDate={handleSelectStartDate}
          allowClear={allowClear}
          onClear={() => { onChange(null, null); setOpenPanel(null); }}
          headerTitle={`${startLabel} Date`}
        />
      </PopoverPortal>

      <PopoverPortal
        open={openPanel === 'start-time'}
        anchorRef={startTimeRef}
        onClose={() => setOpenPanel(null)}
        width={256}
        estimatedHeight={320}
      >
        <TimePanel
          selectedDate={startDate}
          minDateTime={effectiveMin}
          minuteStep={minuteStep}
          onSelectTime={handleSelectStartTime}
          headerTitle={`${startLabel} Time`}
        />
      </PopoverPortal>

      <PopoverPortal
        open={openPanel === 'end-date'}
        anchorRef={endDateRef}
        onClose={() => setOpenPanel(null)}
        width={304}
        estimatedHeight={340}
      >
        <CalendarPanel
          selectedDate={endDate}
          rangeStart={startDate}
          rangeEnd={endDate}
          minDate={startDate || effectiveMin}
          onSelectDate={handleSelectEndDate}
          allowClear={allowClear}
          onClear={() => { onChange(startDate, null); setOpenPanel(null); }}
          headerTitle={`${endLabel} Date`}
        />
      </PopoverPortal>

      <PopoverPortal
        open={openPanel === 'end-time'}
        anchorRef={endTimeRef}
        onClose={() => setOpenPanel(null)}
        width={256}
        estimatedHeight={320}
      >
        <TimePanel
          selectedDate={endDate}
          minDateTime={endMinDateTime}
          minuteStep={minuteStep}
          onSelectTime={handleSelectEndTime}
          headerTitle={`${endLabel} Time`}
        />
      </PopoverPortal>
    </div>
  );
}
