"use client";

import { useState, useEffect } from "react";

interface AnalyticsProps {
  onNavigateToChat: () => void;
  onNavigateToTimeline: () => void;
  onNavigateToCalendar: () => void;
  onBack: () => void;
}

interface AnalyticsData {
  total_task: number;
  pending_task: number;
  completed_task: number;
  in_progress_task: number;
  sentiment_analysis: {
    joy: number;
    calm: number;
    sadness: number;
    stress: number;
    focus: number;
  };
  heatmap: Array<{
    date: string;
    emotion: string;
    habit: string;
    emoji: string;
  }>;
}

export default function Analytics({ onNavigateToChat, onNavigateToTimeline, onNavigateToCalendar, onBack }: AnalyticsProps) {
  const [activePill, setActivePill] = useState("Custom Range");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(new Date());
  const [habitStreaks, setHabitStreaks] = useState<{ habit: string; streak: number }[]>([]);
  const [selectedHabitIndex, setSelectedHabitIndex] = useState(0);
  const [heatmapView, setHeatmapView] = useState<"calendar" | "cards">("calendar");

  useEffect(() => {
    fetchAnalyticsData();
  }, []);

  // Recompute habit streaks when analytics data changes
  useEffect(() => {
    if (!analyticsData?.heatmap || analyticsData.heatmap.length === 0) {
      setHabitStreaks([]);
      setSelectedHabitIndex(0);
      return;
    }

    // Sort heatmap entries by date ascending
    const sorted = [...analyticsData.heatmap].sort((a, b) => {
      const [da, ma, ya] = a.date.split("-").map(Number);
      const [db, mb, yb] = b.date.split("-").map(Number);
      return new Date(ya, ma - 1, da).getTime() - new Date(yb, mb - 1, db).getTime();
    });

    const streakMap: Record<string, number> = {};
    const currentMap: Record<string, number> = {};
    let prevHabit = "";
    let prevDate: Date | null = null;

    sorted.forEach((item) => {
      const { habit, date } = item;
      const [d, m, y] = date.split("-").map(Number);
      const curDate = new Date(y, m - 1, d);

      // Only track streaks for non-empty habits
      const habitKey = (habit || "").trim();
      if (!habitKey) return;

      const isConsecutive =
        prevHabit === habitKey &&
        prevDate !== null &&
        (curDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24) === 1;

      if (isConsecutive) {
        currentMap[habitKey] = (currentMap[habitKey] || 1) + 1;
      } else {
        currentMap[habitKey] = Math.max(1, currentMap[habitKey] || 1);
      }

      streakMap[habitKey] = Math.max(streakMap[habitKey] || 0, currentMap[habitKey]);

      prevHabit = habitKey;
      prevDate = curDate;
    });

    const streakArray = Object.entries(streakMap)
      .map(([habit, streak]) => ({ habit, streak }))
      .sort((a, b) => b.streak - a.streak || a.habit.localeCompare(b.habit));

    setHabitStreaks(streakArray);
    setSelectedHabitIndex(0);
  }, [analyticsData]);

  const fetchAnalyticsData = async () => {
    setLoading(true);
    try {
      const response = await fetch("http://localhost:5000/hackathon/analytics");
      if (response.ok) {
        const data = await response.json();
        setAnalyticsData(data);
      } else {
        console.error("Failed to fetch analytics data");
      }
    } catch (err) {
      console.error("Error fetching analytics data:", err);
    } finally {
      setLoading(false);
    }
  };

  // Calculate sentiment percentages
  const getSentimentPercentages = () => {
    if (!analyticsData) return { joy: 0, calm: 0, sadness: 0, stress: 0, focus: 0 };
    
    const total = Object.values(analyticsData.sentiment_analysis).reduce((a, b) => a + b, 0);
    if (total === 0) return { joy: 0, calm: 0, sadness: 0, stress: 0, focus: 0 };
    
    return {
      joy: Math.round((analyticsData.sentiment_analysis.joy / total) * 100),
      calm: Math.round((analyticsData.sentiment_analysis.calm / total) * 100),
      sadness: Math.round((analyticsData.sentiment_analysis.sadness / total) * 100),
      stress: Math.round((analyticsData.sentiment_analysis.stress / total) * 100),
      focus: Math.round((analyticsData.sentiment_analysis.focus / total) * 100),
    };
  };

  // Process heatmap data for calendar display
  const processHeatmapData = () => {
    if (!analyticsData || !analyticsData.heatmap) return new Map();
    
    // Create a map of day number to heatmap data
    const heatmapMap = new Map();
    const selectedMonthNum = selectedMonth.getMonth() + 1;
    const selectedYear = selectedMonth.getFullYear();
    
    analyticsData.heatmap.forEach((item) => {
      const dateStr = item.date; // Format: "DD-MM-YYYY"
      const [day, month, year] = dateStr.split("-");
      const dayNum = parseInt(day, 10);
      const monthNum = parseInt(month, 10);
      const yearNum = parseInt(year, 10);
      
      // Only include dates from selected month
      if (monthNum === selectedMonthNum && yearNum === selectedYear) {
        heatmapMap.set(dayNum, {
          day: dayNum,
          emoji: item.emoji,
          emotion: item.emotion,
          habit: item.habit
        });
      }
    });
    
    return heatmapMap;
  };

  const navigateMonth = (direction: "prev" | "next") => {
    setSelectedMonth((prev) => {
      const newDate = new Date(prev);
      if (direction === "prev") {
        newDate.setMonth(prev.getMonth() - 1);
      } else {
        newDate.setMonth(prev.getMonth() + 1);
      }
      return newDate;
    });
  };

  const sentimentPercentages = getSentimentPercentages();
  const heatmapData = processHeatmapData();

  // Calculate task status percentages for donut chart
  const getTaskStatusPercentages = () => {
    if (!analyticsData || !analyticsData.total_task || analyticsData.total_task === 0) {
      return { completed: 0, pending: 0, inProgress: 0 };
    }
    
    const completedCount = analyticsData.completed_task || 0;
    const pendingCount = analyticsData.pending_task || 0;
    const inProgressCount = analyticsData.in_progress_task || 0;
    
    const completed = Math.round((completedCount / analyticsData.total_task) * 100);
    const pending = Math.round((pendingCount / analyticsData.total_task) * 100);
    const inProgress = Math.round((inProgressCount / analyticsData.total_task) * 100);
    
    return { completed: isNaN(completed) ? 0 : completed, pending: isNaN(pending) ? 0 : pending, inProgress: isNaN(inProgress) ? 0 : inProgress };
  };

  const taskStatusPercentages = getTaskStatusPercentages();

  // Generate conic gradient for donut chart
  const getDonutGradient = () => {
    const { completed, pending, inProgress } = taskStatusPercentages;
    let gradient = '';
    let currentPercent = 0;
    
    // Completed (green)
    if (completed > 0) {
      gradient += `#9fbfa0 0% ${completed}%`;
      currentPercent = completed;
    }
    
    // Pending (orange)
    if (pending > 0) {
      if (gradient) gradient += ', ';
      gradient += `#eebfa2 ${currentPercent}% ${currentPercent + pending}%`;
      currentPercent += pending;
    }
    
    // In Progress (blue)
    if (inProgress > 0) {
      if (gradient) gradient += ', ';
      gradient += `#a3c4dc ${currentPercent}% ${currentPercent + inProgress}%`;
      currentPercent += inProgress;
    }
    
    // Remaining transparent
    if (currentPercent < 100) {
      if (gradient) gradient += ', ';
      gradient += `transparent ${currentPercent}% 100%`;
    }
    
    return gradient;
  };

  return (
    <div className="flex h-screen bg-white text-gray-900">
      {/* Sidebar - Same as Chat */}
      <div
        className={`${
          sidebarOpen ? "w-64" : "w-0"
        } transition-all duration-300 flex flex-col bg-gray-100 border-r border-gray-300 overflow-hidden`}
      >
        <div className="p-3 space-y-2">
          {/* Navigation Buttons */}
          <button
            onClick={onNavigateToChat}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg hover:bg-gray-200 transition-colors border border-gray-300 bg-white"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
              />
            </svg>
            <span className="text-sm font-medium">Chat</span>
          </button>

          <button
            onClick={() => {}}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg bg-gray-200 transition-colors border border-gray-300"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
              />
            </svg>
            <span className="text-sm font-medium">Analytics</span>
          </button>

          <button
            onClick={onNavigateToTimeline}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg hover:bg-gray-200 transition-colors border border-gray-300 bg-white"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <span className="text-sm font-medium">Timeline</span>
          </button>

          <button
            onClick={onNavigateToCalendar}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg hover:bg-gray-200 transition-colors border border-gray-300 bg-white"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            <span className="text-sm font-medium">Calendar</span>
          </button>

          {/* Search */}
          <div className="relative">
            <input
              type="text"
              placeholder="Search"
              className="w-full px-3 py-2 pl-8 text-sm rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900"
            />
            <svg
              className="absolute left-2.5 top-2.5 w-4 h-4 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>
        </div>

        {/* Empty space for future content */}
        <div className="flex-1 overflow-y-auto px-3">
          <div className="text-xs font-semibold text-gray-600 px-3 py-2 uppercase">
            Quick Access
          </div>
        </div>

        {/* User Profile */}
        <div className="p-3 border-t border-gray-300">
          <div className="flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-gray-200 transition-colors">
            <div className="w-8 h-8 rounded-full bg-gray-400 flex items-center justify-center text-white text-sm font-semibold">
              U
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">Santhosh</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Analytics Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-300 bg-white">
          <div className="flex items-center gap-2">
            <button
              onClick={onBack}
              className="p-2 hover:bg-gray-100 rounded-lg"
              title="Back to Home"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
            </button>
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 hover:bg-gray-100 rounded-lg"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <h1 className="text-lg font-semibold">Analytics Dashboard</h1>
          </div>
        </div>

        {/* Analytics Content */}
        <div className="flex-1 overflow-y-auto bg-[#f9f7f2] font-[var(--font-caveat)]" style={{
          backgroundImage: 'radial-gradient(#d1d1d1 1px, transparent 1px)',
          backgroundSize: '20px 20px'
        }}>
          <div className="max-w-[1400px] mx-auto p-3">

            {/* Header */}
            <header className="flex justify-between items-center mb-1">
              <h1 className="text-2xl font-bold">Analytics Dashboard</h1>
            </header>

          {/* Date Range Pills */}
          <div className="flex gap-2 mb-2">
            {["Week", "Month", "Custom Range"].map((pill) => (
              <div
                key={pill}
                onClick={() => setActivePill(pill)}
                className={`px-3 py-0.5 rounded-xl cursor-pointer text-sm font-semibold shadow-md transition-all ${
                  activePill === pill
                    ? "bg-white border border-gray-300"
                    : "bg-gray-100"
                }`}
              >
                {pill}
              </div>
            ))}
          </div>

          {/* Dashboard Grid */}
          <div className="grid grid-cols-3 gap-3 auto-rows-auto">
            {/* Stat Cards */}
            <div className="bg-white rounded-2xl p-4 shadow-lg flex flex-col items-center justify-center border-b-2 border-black/10" style={{
              backgroundColor: '#fdf2f2',
              border: '2px solid #f4dada'
            }}>
              <div className="text-2xl mb-0.5">✏️</div>
              <div className="text-sm opacity-80">Total Task:</div>
              <div className="text-2xl font-bold">{loading ? "..." : (analyticsData?.total_task || 0)}</div>
            </div>

            <div className="bg-white rounded-2xl p-4 shadow-lg flex flex-col items-center justify-center border-b-2 border-black/10" style={{
              backgroundColor: '#fffdf2',
              border: '2px solid #fbf4da'
            }}>
              <div className="text-2xl mb-0.5">⭕</div>
              <div className="text-sm opacity-80">Pending Task:</div>
              <div className="text-2xl font-bold">{loading ? "..." : (analyticsData?.pending_task || 0)}</div>
            </div>

            <div className="bg-white rounded-2xl p-4 shadow-lg flex flex-col items-center justify-center border-b-2 border-black/10" style={{
              backgroundColor: '#f8f2fd',
              border: '2px solid #ecdcf6'
            }}>
              <div className="text-2xl mb-0.5">😊</div>
              <div className="text-sm opacity-80">Mood score:</div>
              <div className="text-2xl font-bold">8.5/10</div>
            </div>

            {/* Row 2: Charts */}
            <div className="col-span-3 grid grid-cols-2 gap-3">
              {/* Donut Chart */}
              <div className="bg-white rounded-2xl p-3 shadow-lg h-64 flex flex-col items-center">
                <div className="text-lg font-bold mb-2 text-center">Task Status Overview</div>
                <div className="relative w-[150px] h-[150px] mt-2">
                  <div
                    className="w-full h-full rounded-full border border-black/10"
                    style={{
                      background: `conic-gradient(${getDonutGradient()})`,
                      mask: 'radial-gradient(transparent 55%, black 56%)',
                      WebkitMask: 'radial-gradient(transparent 55%, black 56%)'
                    }}
                  ></div>
                </div>
                <div className="w-full flex flex-col gap-1 text-xs mt-1 px-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-3 rounded border border-gray-800" style={{ backgroundColor: '#9fbfa0' }}></div>
                      <span>Completed</span>
                    </div>
                    <span className="font-semibold">{taskStatusPercentages.completed}%</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-3 rounded border border-gray-800" style={{ backgroundColor: '#eebfa2' }}></div>
                      <span>Pending</span>
                    </div>
                    <span className="font-semibold">{taskStatusPercentages.pending}%</span>
                  </div>
                  {taskStatusPercentages.inProgress > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <div className="w-3 h-3 rounded border border-gray-800" style={{ backgroundColor: '#a3c4dc' }}></div>
                        <span>In-progress</span>
                      </div>
                      <span className="font-semibold">{taskStatusPercentages.inProgress}%</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Line Chart */}
              <div className="bg-white rounded-2xl p-3 shadow-lg h-64 flex flex-col">
                <div className="text-lg font-bold mb-2 text-center">Productivity Trend</div>
                <div className="relative w-full h-full p-1 pl-8 pb-6">
                  <svg className="w-full h-[80%] overflow-visible" viewBox="0 0 300 150" preserveAspectRatio="none">
                    <path
                      className="area"
                      d="M20,60 Q80,20 150,80 T280,50 V150 H20 Z"
                      fill="rgba(244, 218, 218, 0.4)"
                    />
                    <path
                      className="line"
                      d="M20,60 Q80,20 150,80 T280,50"
                      fill="none"
                      stroke="#555"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <circle cx="20" cy="60" r="4" fill="#dcdcdc" stroke="#333" strokeWidth="1.5" />
                    <text x="15" y="50" fontSize="12" fill="#333">80</text>
                    <circle cx="100" cy="40" r="4" fill="#dcdcdc" stroke="#333" strokeWidth="1.5" />
                    <text x="95" y="30" fontSize="12" fill="#333">92</text>
                    <circle cx="190" cy="85" r="4" fill="#dcdcdc" stroke="#333" strokeWidth="1.5" />
                    <text x="185" y="75" fontSize="12" fill="#333">75</text>
                    <circle cx="280" cy="50" r="4" fill="#dcdcdc" stroke="#333" strokeWidth="1.5" />
                    <text x="275" y="40" fontSize="12" fill="#333">88</text>
                  </svg>
                  <div className="absolute bottom-0 w-full flex justify-around text-xs pl-5">
                    <span>Week 1</span>
                    <span>Week 2</span>
                    <span>Week 3</span>
                    <span>Week 4</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Row 3: Heatmap and Sentiment */}
            <div className="col-span-3 grid grid-cols-[1.2fr_0.8fr] gap-3">
              {/* Heatmap */}
              <div className="bg-white rounded-2xl p-3 shadow-lg">
                <div className="text-lg font-bold mb-1 text-center">Habit & Mood Heatmap</div>
                <div className="flex items-center justify-center gap-2 mb-2">
                  {[
                    { key: "calendar", label: "Calendar View" },
                    { key: "cards", label: "Habit Cards" },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      onClick={() => setHeatmapView(opt.key as "calendar" | "cards")}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors border ${
                        heatmapView === opt.key
                          ? "bg-gray-900 text-white border-gray-900"
                          : "bg-white text-gray-700 border-gray-300 hover:bg-gray-100"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {heatmapView === "calendar" && (
                  <>
                    <div className="flex items-center justify-center gap-3 mb-1">
                      <button
                        onClick={() => navigateMonth("prev")}
                        className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
                        title="Previous month"
                      >
                        <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                      </button>
                      <div className="text-center text-sm font-semibold min-w-[140px]">
                        {selectedMonth.toLocaleString('default', { month: 'long', year: 'numeric' })}
                      </div>
                      <button
                        onClick={() => navigateMonth("next")}
                        className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
                        title="Next month"
                      >
                        <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      </button>
                    </div>
                    <div className="grid grid-cols-7 gap-1 mt-1">
                      {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                        <div key={day} className="text-center font-bold text-xs mb-0.5">
                          {day}
                        </div>
                      ))}
                      <div className="invisible"></div>
                      <div className="invisible"></div>
                      
                      {/* Calendar dates - Generate days for selected month */}
                      {(() => {
                        const year = selectedMonth.getFullYear();
                        const month = selectedMonth.getMonth();
                        const firstDay = new Date(year, month, 1).getDay();
                        const daysInMonth = new Date(year, month + 1, 0).getDate();
                        const days = [];
                        
                        // Add empty cells for days before month starts
                        for (let i = 0; i < firstDay; i++) {
                          days.push(null);
                        }
                        
                        // Add days of the month
                        for (let day = 1; day <= daysInMonth; day++) {
                          const heatmapItem = heatmapData.get(day);
                          const emoji = heatmapItem?.emoji || '📅';
                          const habit = (heatmapItem?.habit || '').toLowerCase();
                          
                          // Habit-based color mapping for clearer differentiation
                          const habitColorMap: Record<string, string> = {
                            'work occupied': '#dcebdc',
                            'focused': '#fbf4da',
                            'balanced': '#a3c4dc',
                            'self care': '#f4dada',
                            'review': '#fbf4da',
                            'movement': '#d8e8ff',
                          };
                          const color = habitColorMap[habit] || '#e0e0e0';
                          
                          days.push({ day, color, emoji });
                        }
                        
                        return days.map((item, index) => {
                          if (!item) {
                            return <div key={`empty-${index}`} className="aspect-square"></div>;
                          }
                          return (
                            <div
                              key={item.day}
                              className="aspect-square rounded border border-gray-800 flex flex-col items-center justify-center text-xs relative"
                              style={{ backgroundColor: item.color }}
                            >
                              {item.day}
                              <span className="text-[10px] mt-0.5">{item.emoji}</span>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </>
                )}

                {heatmapView === "cards" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-2">
                    {(() => {
                      const summaries: { habit: string; count: number; streak: number }[] = [];
                      if (analyticsData?.heatmap) {
                        const month = selectedMonth.getMonth() + 1;
                        const year = selectedMonth.getFullYear();
                        const habitCountMap: Record<string, number> = {};

                        analyticsData.heatmap.forEach((item) => {
                          const [d, m, y] = item.date.split("-").map(Number);
                          if (m === month && y === year) {
                            const key = (item.habit || "").trim();
                            if (!key) return;
                            habitCountMap[key] = (habitCountMap[key] || 0) + 1;
                          }
                        });

                        const streakLookup: Record<string, number> = {};
                        habitStreaks.forEach(({ habit, streak }) => {
                          streakLookup[habit] = streak;
                        });

                        Object.entries(habitCountMap).forEach(([habit, count]) => {
                          summaries.push({
                            habit,
                            count,
                            streak: streakLookup[habit] || 0,
                          });
                        });
                      }

                      if (summaries.length === 0) {
                        return (
                          <div className="col-span-full text-center text-sm text-gray-600 bg-gray-50 rounded-lg py-4">
                            No habit data for this month.
                          </div>
                        );
                      }

                      return summaries
                        .sort((a, b) => b.streak - a.streak || b.count - a.count)
                        .map(({ habit, count, streak }) => {
                          const goal = 30; // simple monthly goal placeholder
                          const progress = Math.min(100, Math.round((count / goal) * 100));

                          return (
                            <div
                              key={habit}
                              className="bg-white rounded-xl p-3 border border-gray-200 shadow-sm flex flex-col gap-2"
                            >
                              <div className="flex items-center justify-between">
                                <div className="text-sm font-semibold capitalize text-gray-900">
                                  {habit}
                                </div>
                                <div className="text-xs text-gray-500 flex items-center gap-1">
                                  <span role="img" aria-label="fire">🔥</span>
                                  <span>{streak} day streak</span>
                                </div>
                              </div>
                              <div className="text-xs text-gray-600">
                                This month: {count} days
                              </div>
                              <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden border border-gray-200">
                                <div
                                  className="h-full bg-gradient-to-r from-green-400 to-green-600"
                                  style={{ width: `${progress}%` }}
                                />
                              </div>
                              <div className="flex justify-between text-[11px] text-gray-500">
                                <span>Progress</span>
                                <span>{progress}%</span>
                              </div>
                            </div>
                          );
                        });
                    })()}
                  </div>
                )}
              </div>

              {/* Sentiment Analytics */}
              <div className="bg-white rounded-2xl p-3 shadow-lg">
                <div className="text-lg font-bold mb-2 text-center">Sentiment Analytics</div>
                <div className="flex flex-col gap-2 w-full px-1">
                  {[
                    { label: 'Joy', width: sentimentPercentages.joy, color: '#eebfa2', icon: '😃' },
                    { label: 'Calm', width: sentimentPercentages.calm, color: '#9fbfa0', icon: '😌' },
                    { label: 'Focus', width: sentimentPercentages.focus, color: '#fbf4da', icon: '🧐' },
                    { label: 'Stress', width: sentimentPercentages.stress, color: '#f4dada', icon: '😫' },
                    { label: 'Sadness', width: sentimentPercentages.sadness, color: '#a3c4dc', icon: '😢' },
                  ].map(({ label, width, color, icon }) => (
                    <div key={label} className="grid grid-cols-[50px_1fr_35px] items-center gap-1.5">
                      <span className="text-sm">{label}</span>
                      <div className="h-7 bg-white border-2 border-gray-800 rounded-full relative overflow-hidden">
                        <div
                          className="h-full border-r-2 border-gray-800 flex items-center justify-end pr-1"
                          style={{ width: `${width}%`, backgroundColor: color }}
                        >
                          <span className="text-base">{icon}</span>
                        </div>
                      </div>
                      <span className="text-sm">{width}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}

