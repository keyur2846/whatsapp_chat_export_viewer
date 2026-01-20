import { useState, useMemo, useEffect, useRef } from 'react';

interface CalendarPickerProps {
  availableDates: string[]; // ISO date strings
  onDateSelect: (date: string) => void;
  selectedDate: string | null;
}

export default function CalendarPicker({ availableDates, onDateSelect, selectedDate }: CalendarPickerProps) {
  // Memoize today to avoid recreating on every render
  const today = useMemo(() => new Date(), []);
  const todayDateString = useMemo(() => today.toDateString(), [today]);
  
  const [viewMode, setViewMode] = useState<'calendar' | 'year'>('calendar');
  
  const [currentMonth, setCurrentMonth] = useState(() => {
    // Start with the selected date if it exists, otherwise most recent date with messages, or today
    if (selectedDate) {
      const [y, m] = selectedDate.split('-').map(Number);
      return new Date(y, m - 1, 1);
    }
    if (availableDates.length > 0) {
      // availableDates are sorted newest first (descending) based on lib/import/db.ts
      // So we take the first one (index 0) to get the most recent date
      const [y, m] = availableDates[0].split('-').map(Number);
      return new Date(y, m - 1, 1);
    }
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });

  // Set of available dates for quick lookup
  const availableDateSet = useMemo(() => new Set(availableDates), [availableDates]);

  // Extract unique years from available dates
  const availableYears = useMemo(() => {
    const years = new Set<number>();
    years.add(today.getFullYear()); // Always include current year
    
    availableDates.forEach(date => {
      const year = parseInt(date.split('-')[0], 10);
      if (!isNaN(year)) years.add(year);
    });
    
    // Convert to array and sort descending
    return Array.from(years).sort((a, b) => b - a);
  }, [availableDates, today]);
  
  // Also create a set for quick lookup of which years have messages
  const yearsWithMessages = useMemo(() => {
    const years = new Set<number>();
    availableDates.forEach(date => {
      const year = parseInt(date.split('-')[0], 10);
      if (!isNaN(year)) years.add(year);
    });
    return years;
  }, [availableDates]);

  // Generate calendar days
  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    
    // First day of month
    const firstDay = new Date(year, month, 1);
    const startingDay = firstDay.getDay(); // 0 = Sunday
    
    // Last day of month
    const lastDay = new Date(year, month + 1, 0);
    const totalDays = lastDay.getDate();
    
    const days: { date: Date | null; isAvailable: boolean; isSelected: boolean; isToday: boolean; isCurrentMonth: boolean; dayNum: number }[] = [];
    
    // Previous month filler
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = 0; i < startingDay; i++) {
      days.unshift({ 
        date: null, // We generally don't select prev month days in this UI
        isAvailable: false, 
        isSelected: false, 
        isToday: false,
        isCurrentMonth: false,
        dayNum: prevMonthLastDay - i
      });
    }
    
    // Current month days
    for (let day = 1; day <= totalDays; day++) {
      const date = new Date(year, month, day);
      // Adjust for timezone issues by using YYYY-MM-DD format manually
      const yearStr = date.getFullYear();
      const monthStr = String(date.getMonth() + 1).padStart(2, '0');
      const dayStr = String(date.getDate()).padStart(2, '0');
      const dateStr = `${yearStr}-${monthStr}-${dayStr}`;
      
      const isAvailable = availableDateSet.has(dateStr);
      const isSelected = selectedDate === dateStr;
      const isToday = date.toDateString() === todayDateString;
      
      days.push({ 
        date, 
        isAvailable, 
        isSelected, 
        isToday,
        isCurrentMonth: true,
        dayNum: day 
      });
    }

    // Next month filler to complete the grid (6 rows * 7 cols = 42)
    const remainingSlots = 42 - days.length;
    for (let i = 1; i <= remainingSlots; i++) {
      days.push({
        date: null,
        isAvailable: false,
        isSelected: false,
        isToday: false,
        isCurrentMonth: false,
        dayNum: i
      });
    }
    
    return days;
  }, [currentMonth, availableDateSet, selectedDate, todayDateString]);

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const dayNames = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

  const goToPrevMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  };

  const goToNextMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  };

  const handleDayClick = (date: Date | null, isAvailable: boolean) => {
    if (date && isAvailable) {
      // Format as YYYY-MM-DD manually to avoid timezone shifts
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;
      onDateSelect(dateStr);
    }
  };

  const handleYearSelect = (year: number) => {
    setCurrentMonth(new Date(year, currentMonth.getMonth(), 1));
    setViewMode('calendar');
  };

  const toggleViewMode = () => {
    setViewMode(prev => prev === 'calendar' ? 'year' : 'calendar');
  };

  // Scroll current year into view when opening year picker
  const yearListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (viewMode === 'year' && yearListRef.current) {
      const selectedYearBtn = yearListRef.current.querySelector('[data-selected-year="true"]');
      if (selectedYearBtn) {
        selectedYearBtn.scrollIntoView({ block: 'center', behavior: 'auto' });
      }
    }
  }, [viewMode]);

  return (
    <div className="w-full bg-[#233138] shadow-2xl rounded-xl overflow-hidden border border-[#222d34] select-none font-sans flex flex-col max-h-[420px]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 bg-[#202c33] border-b border-[#222d34] shrink-0 z-10">
        {viewMode === 'calendar' ? (
          <button
            onClick={goToPrevMonth}
            className="p-1.5 rounded-full text-[#aebac1] hover:bg-[#374248] hover:text-[#e9edef] transition-colors"
            aria-label="Previous month"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
        ) : (
          <div className="w-9" /> /* Spacer to keep title centered */
        )}
        
        <button 
          onClick={toggleViewMode}
          className="text-[17px] font-medium text-[#e9edef] hover:bg-[#374248] px-3 py-1 rounded-lg transition-colors flex items-center gap-2 group"
        >
          {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
          <svg 
            className={`w-4 h-4 text-[#aebac1] group-hover:text-[#e9edef] transition-transform duration-200 ${viewMode === 'year' ? 'rotate-180' : ''}`} 
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>
        
        {viewMode === 'calendar' ? (
          <button
            onClick={goToNextMonth}
            className="p-1.5 rounded-full text-[#aebac1] hover:bg-[#374248] hover:text-[#e9edef] transition-colors"
            aria-label="Next month"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        ) : (
          <div className="w-9" /> /* Spacer */
        )}
      </div>

      <div className="relative overflow-hidden h-[340px] bg-[#233138]">
        {/* Calendar View */}
        <div 
          className={`
            absolute inset-0 p-4 transition-all duration-300 transform
            ${viewMode === 'calendar' ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-10 pointer-events-none'}
          `}
        >
          {/* Day Names */}
          <div className="grid grid-cols-7 mb-2">
            {dayNames.map(day => (
              <div key={day} className="text-center text-[13px] font-medium text-[#8696a0] py-1">
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-y-1">
            {calendarDays.map((day, index) => (
              <div
                key={index}
                onClick={() => day.isCurrentMonth && handleDayClick(day.date, day.isAvailable)}
                className={`
                  relative h-10 w-10 mx-auto flex items-center justify-center text-[14px] rounded-full transition-all duration-200
                  ${!day.isCurrentMonth ? 'text-[#8696a0]/30 cursor-default' : ''}
                  ${day.isCurrentMonth && day.isAvailable ? 'cursor-pointer hover:bg-[#2a3942] text-[#e9edef]' : ''}
                  ${day.isCurrentMonth && !day.isAvailable ? 'text-[#8696a0] cursor-default opacity-50' : ''}
                  ${day.isSelected ? '!bg-[#00a884] !text-white shadow-md' : ''}
                  ${day.isToday && !day.isSelected ? 'border border-[#00a884]' : ''}
                `}
              >
                <span className="relative z-10">{day.dayNum}</span>
                
                {/* Has messages indicator dot */}
                {day.isCurrentMonth && day.isAvailable && !day.isSelected && (
                  <div className="absolute bottom-1.5 left-1/2 transform -translate-x-1/2 w-1 h-1 rounded-full bg-[#00a884]"></div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Year View */}
        <div 
          ref={yearListRef}
          className={`
            absolute inset-0 overflow-y-auto custom-scrollbar transition-all duration-300 transform bg-[#233138]
            ${viewMode === 'year' ? 'opacity-100 scale-100 pointer-events-auto' : 'opacity-0 scale-95 pointer-events-none'}
          `}
        >
          <div className="grid grid-cols-3 gap-4 p-4">
            {availableYears.map(year => {
              const isSelectedYear = year === currentMonth.getFullYear();
              const hasMessages = yearsWithMessages.has(year);
              
              return (
                <button
                  key={year}
                  data-selected-year={isSelectedYear}
                  onClick={() => handleYearSelect(year)}
                  className={`
                    py-3 px-2 rounded-xl text-[15px] font-medium transition-all duration-200
                    ${isSelectedYear ? 'bg-[#00a884] text-white shadow-md scale-105' : ''}
                    ${!isSelectedYear && hasMessages ? 'bg-[#2a3942] text-[#e9edef] hover:bg-[#374248]' : ''}
                    ${!isSelectedYear && !hasMessages ? 'text-[#8696a0] hover:bg-[#2a3942]/50' : ''}
                  `}
                >
                  {year}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer / Legend */}
      <div className="px-4 py-3 bg-[#202c33] border-t border-[#222d34] flex items-center gap-2 shrink-0 z-10">
        <div className="w-2.5 h-2.5 rounded-full bg-[#00a884]"></div>
        <span className="text-[13px] text-[#8696a0] font-medium">Has messages</span>
      </div>
    </div>
  );
}
