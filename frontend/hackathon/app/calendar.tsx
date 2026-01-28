"use client";

import { useState, useEffect } from "react";

interface CalendarProps {
  onNavigateToChat: () => void;
  onNavigateToTimeline: () => void;
  onNavigateToAnalytics: () => void;
  onBack: () => void;
}

interface Goal {
  id: string;
  text: string;
  completed: boolean;
}

interface TaskItem {
  time: string;
  symbol: string;
  taskType: string;
  content: string;
  subcontent: string[];
  status: string;
}

interface CalendarData {
  date: string;
  day: string;
  Page?: number;
  items: TaskItem[];
  Habit?: string;
  Emotion?: string;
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
  heatmap: any[];
}

export default function Calendar({ onNavigateToChat, onNavigateToTimeline, onNavigateToAnalytics, onBack }: CalendarProps) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [goals, setGoals] = useState<Goal[]>([
    { id: "1", text: 'Finish reading "The Silent Patient"', completed: true },
    { id: "2", text: "Go hiking at least twice", completed: false },
    { id: "3", text: "Start learning pottery", completed: false },
  ]);
  const [newGoalText, setNewGoalText] = useState("");
  const [showTaskPopup, setShowTaskPopup] = useState(false);
  const [taskData, setTaskData] = useState<CalendarData | null>(null);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Fetch analytics data on component mount
  useEffect(() => {
    const fetchAnalytics = async () => {
      setLoadingAnalytics(true);
      try {
        const response = await fetch("http://localhost:5000/hackathon/analytics");
        if (response.ok) {
          const data = await response.json();
          setAnalyticsData(data);
        }
      } catch (error) {
        console.error("Error fetching analytics:", error);
      } finally {
        setLoadingAnalytics(false);
      }
    };

    fetchAnalytics();
  }, []);

  // Calculate average mood score from sentiment analysis
  const getAverageMood = () => {
    if (!analyticsData) return "0/10";

    const { sentiment_analysis } = analyticsData;
    const totalEntries = sentiment_analysis.joy + sentiment_analysis.calm +
                        sentiment_analysis.sadness + sentiment_analysis.stress + sentiment_analysis.focus;

    if (totalEntries === 0) return "0/10";

    // Convert emotions to scores (Joy=9, Calm=8, Focus=7, Stress=4, Sadness=3)
    const totalScore = (sentiment_analysis.joy * 9) +
                      (sentiment_analysis.calm * 8) +
                      (sentiment_analysis.focus * 7) +
                      (sentiment_analysis.stress * 4) +
                      (sentiment_analysis.sadness * 3);

    const averageScore = Math.round(totalScore / totalEntries);
    return `${averageScore}/10`;
  };

  // Get mood emoji based on average score
  const getMoodEmoji = () => {
    if (!analyticsData) return "😐";

    const score = parseInt(getAverageMood().split('/')[0]);

    if (score >= 8) return "😊";
    if (score >= 6) return "🙂";
    if (score >= 4) return "😐";
    return "😔";
  };

  // Get days in month
  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const days = [];
    
    // Add previous month's trailing days
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startingDayOfWeek - 1; i >= 0; i--) {
      days.push({
        date: prevMonthLastDay - i,
        isCurrentMonth: false,
        fullDate: new Date(year, month - 1, prevMonthLastDay - i),
      });
    }

    // Add current month's days
    for (let day = 1; day <= daysInMonth; day++) {
      days.push({
        date: day,
        isCurrentMonth: true,
        fullDate: new Date(year, month, day),
      });
    }

    // Add next month's leading days to fill the grid
    const remainingDays = 42 - days.length; // 6 rows × 7 days
    for (let day = 1; day <= remainingDays; day++) {
      days.push({
        date: day,
        isCurrentMonth: false,
        fullDate: new Date(year, month + 1, day),
      });
    }

    return days;
  };

  const monthNames = ["January", "February", "March", "April", "May", "June", 
    "July", "August", "September", "October", "November", "December"];
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const navigateMonth = (direction: "prev" | "next") => {
    setCurrentDate((prev) => {
      const newDate = new Date(prev);
      if (direction === "prev") {
        newDate.setMonth(prev.getMonth() - 1);
      } else {
        newDate.setMonth(prev.getMonth() + 1);
      }
      return newDate;
    });
  };

  const goToToday = () => {
    const today = new Date();
    setCurrentDate(today);
    setSelectedDate(today);
  };

  const isToday = (date: Date) => {
    const today = new Date();
    return (
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    );
  };

  const isSelected = (date: Date) => {
    return (
      date.getDate() === selectedDate.getDate() &&
      date.getMonth() === selectedDate.getMonth() &&
      date.getFullYear() === selectedDate.getFullYear()
    );
  };

  const hasEvent = (date: Date) => {
    // Example: date 15 has an event
    return date.getDate() === 15 && date.getMonth() === currentDate.getMonth();
  };

  const fetchTasksForDate = async (date: Date) => {
    setLoadingTasks(true);
    setShowTaskPopup(true);
    try {
      const formattedDate = `${date.getDate().toString().padStart(2, '0')}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getFullYear()}`;
      
      const response = await fetch("http://localhost:5000/hackathon/table", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          date: formattedDate,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.table) {
          setTaskData(data.table);
        } else {
          setTaskData(null);
        }
      } else {
        setTaskData(null);
      }
    } catch (err) {
      console.error("Error fetching tasks:", err);
      setTaskData(null);
    } finally {
      setLoadingTasks(false);
    }
  };

  const handleDateClick = (date: Date) => {
    setSelectedDate(date);
    fetchTasksForDate(date);
  };

  const toggleGoal = (id: string) => {
    setGoals((prev) =>
      prev.map((goal) =>
        goal.id === id ? { ...goal, completed: !goal.completed } : goal
      )
    );
  };

  const addGoal = () => {
    if (newGoalText.trim()) {
      setGoals([
        ...goals,
        { id: Date.now().toString(), text: newGoalText, completed: false },
      ]);
      setNewGoalText("");
    }
  };

  const days = getDaysInMonth(currentDate);

  return (
    <div className="min-h-screen bg-[#f9f7f2]">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={onNavigateToChat}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            title="Back to Chat"
          >
            <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
          </button>
          <div className="flex items-center gap-2">
            <svg className="w-6 h-6 text-green-600" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M12.316 3.051a1 1 0 01.633 1.265l-4 12a1 1 0 11-1.898-.632l4-12a1 1 0 011.265-.633zM5.707 6.293a1 1 0 010 1.414L3.414 10l2.293 2.293a1 1 0 11-1.414 1.414l-3-3a1 1 0 010-1.414l3-3a1 1 0 011.414 0zm8.586 0a1 1 0 011.414 0l3 3a1 1 0 010 1.414l-3 3a1 1 0 11-1.414-1.414L16.586 10l-2.293-2.293a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
            <h1 className="text-xl font-semibold text-gray-800">FlowBuJo</h1>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <button className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
            <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </button>
          <button className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
            <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
          </button>
          <button 
            onClick={onNavigateToChat}
            className="p-2 bg-orange-100 rounded-full hover:bg-orange-200 transition-colors"
            title="Go to Chat"
          >
            <svg className="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Panel - Calendar */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-2xl p-6 shadow-lg">
              {/* Calendar Header */}
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-3xl font-semibold text-green-600" style={{ fontFamily: 'var(--font-caveat)' }}>
                  {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => navigateMonth("prev")}
                    className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                    <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>
                  <button
                    onClick={goToToday}
                    className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                    Today
                  </button>
                  <button
                    onClick={() => navigateMonth("next")}
                    className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                    <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 gap-2">
                {/* Day Headers */}
                {dayNames.map((day) => (
                  <div key={day} className="text-center text-sm font-semibold text-gray-600 py-2">
                    {day}
                  </div>
                ))}

                {/* Calendar Days */}
                {days.map((dayObj, index) => {
                  const dayDate = dayObj.fullDate;
                  const isCurrentMonth = dayObj.isCurrentMonth;
                  const isTodayDate = isToday(dayDate);
                  const isSelectedDate = isSelected(dayDate);
                  const hasEventOnDay = hasEvent(dayDate);

                  return (
                    <div
                      key={index}
                      onClick={() => handleDateClick(dayDate)}
                      className={`
                        aspect-square flex flex-col items-center justify-center rounded-lg cursor-pointer transition-all
                        ${isSelectedDate ? "bg-green-200" : isTodayDate ? "bg-green-100" : ""}
                        ${!isCurrentMonth ? "text-gray-400" : "text-gray-700"}
                        ${isSelectedDate && !isCurrentMonth ? "bg-green-100" : ""}
                        hover:bg-gray-50
                      `}
                    >
                      <span className={`text-sm font-medium ${isSelectedDate ? "text-green-800" : ""}`}>
                        {dayObj.date}
                      </span>
                      {hasEventOnDay && (
                        <div className="w-1.5 h-1.5 bg-green-500 rounded-full mt-0.5"></div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Panel - Goals and Statistics */}
          <div className="lg:col-span-1 space-y-6">
            {/* Monthly Goals */}
            <div className="bg-white rounded-2xl p-6 shadow-lg">
              <h3 className="text-2xl font-semibold text-green-600 mb-4" style={{ fontFamily: 'var(--font-caveat)' }}>
                Monthly Goals
              </h3>
              <div className="space-y-3 mb-4">
                {goals.map((goal) => (
                  <label
                    key={goal.id}
                    className="flex items-start gap-3 cursor-pointer group"
                  >
                    <input
                      type="checkbox"
                      checked={goal.completed}
                      onChange={() => toggleGoal(goal.id)}
                      className="mt-1 w-5 h-5 text-green-600 border-gray-300 rounded focus:ring-green-500"
                    />
                    <span
                      className={`text-sm flex-1 ${
                        goal.completed
                          ? "text-gray-400 line-through"
                          : "text-gray-700"
                      }`}
                    >
                      {goal.text}
                    </span>
                  </label>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newGoalText}
                  onChange={(e) => setNewGoalText(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && addGoal()}
                  placeholder="+ Add a goal..."
                  className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                />
                <button
                  onClick={addGoal}
                  className="px-4 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 transition-colors"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Summary Statistics */}
            <div className="bg-white rounded-2xl p-6 shadow-lg">
              <div className="grid grid-cols-2 gap-4">
                {/* Events Card - Total Tasks (since backend doesn't separate events/tasks) */}
                <div className="bg-gray-50 rounded-xl p-4 text-center">
                  <div className="flex justify-center mb-2">
                    <svg className="w-8 h-8 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <div className="text-2xl font-bold text-gray-800">
                    {loadingAnalytics ? "..." : (analyticsData?.total_task || 0)}
                  </div>
                  <div className="text-xs text-gray-600 mt-1">Total Tasks</div>
                </div>

                {/* Tasks Done Card */}
                <div className="bg-gray-50 rounded-xl p-4 text-center">
                  <div className="flex justify-center mb-2">
                    <svg className="w-8 h-8 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div className="text-2xl font-bold text-gray-800">
                    {loadingAnalytics ? "..." : (analyticsData?.completed_task || 0)}
                  </div>
                  <div className="text-xs text-gray-600 mt-1">Tasks Done</div>
                </div>

                {/* In Progress Card */}
                <div className="bg-gray-50 rounded-xl p-4 text-center">
                  <div className="flex justify-center mb-2">
                    <svg className="w-8 h-8 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div className="text-2xl font-bold text-gray-800">
                    {loadingAnalytics ? "..." : (analyticsData?.in_progress_task || 0)}
                  </div>
                  <div className="text-xs text-gray-600 mt-1">In Progress</div>
                </div>

                {/* Avg Mood Card */}
                <div className="bg-gray-50 rounded-xl p-4 text-center">
                  <div className="flex justify-center mb-2">
                    <span className="text-3xl">{getMoodEmoji()}</span>
                  </div>
                  <div className="text-2xl font-bold text-gray-800">{getAverageMood()}</div>
                  <div className="text-xs text-gray-600 mt-1">Avg Mood</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Task Popup Modal */}
      {showTaskPopup && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={() => setShowTaskPopup(false)}>
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full mx-4 max-h-[80vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <div>
                <h2 className="text-2xl font-bold text-gray-900">
                  {taskData ? `${taskData.day}, ${taskData.date}` : "Tasks"}
                </h2>
                {taskData && (
                  <div className="flex items-center gap-3 mt-2 text-sm text-gray-600">
                    {taskData.Page && <span>Page {taskData.Page}</span>}
                    {taskData.Habit && (
                      <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded">
                        {taskData.Habit}
                      </span>
                    )}
                    {taskData.Emotion && (
                      <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded">
                        {taskData.Emotion}
                      </span>
                    )}
                  </div>
                )}
              </div>
              <button
                onClick={() => setShowTaskPopup(false)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <svg className="w-6 h-6 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-6">
              {loadingTasks ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-lg text-gray-600">Loading tasks...</div>
                </div>
              ) : taskData && taskData.items && taskData.items.length > 0 ? (
                <div className="space-y-3">
                  {taskData.items.map((item, index) => {
                    const getStatusColor = () => {
                      const status = item.status?.toLowerCase() || "";
                      if (status.includes("completed")) return "bg-green-100 text-green-700";
                      if (status.includes("pending")) return "bg-yellow-100 text-yellow-700";
                      if (status.includes("in progress")) return "bg-blue-100 text-blue-700";
                      return "bg-gray-100 text-gray-600";
                    };

                    const getStatusLabel = () => {
                      return item.status || "Pending";
                    };

                    return (
                      <div key={index} className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
                        <div className="flex-shrink-0 flex flex-col items-center gap-1">
                          <span className="text-xl font-bold text-gray-800">
                            {item.symbol || "•"}
                          </span>
                          {item.time && (
                            <span className="text-xs text-gray-500 font-medium">{item.time}</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-sm font-medium text-gray-900">
                              {item.content}
                            </span>
                            <span className={`text-xs font-medium px-2 py-0.5 rounded ${getStatusColor()}`}>
                              {getStatusLabel()}
                            </span>
                          </div>
                          {item.subcontent && item.subcontent.length > 0 && (
                            <div className="ml-4 mt-2 space-y-1">
                              {item.subcontent.map((sub, subIndex) => (
                                <div key={subIndex} className="text-xs text-gray-600 flex items-start gap-1">
                                  <span className="text-gray-400">-</span>
                                  <span>{sub}</span>
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="text-xs text-gray-500 mt-1">
                            {item.taskType}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center justify-center py-12">
                  <div className="text-center">
                    <div className="text-lg text-gray-600 mb-2">No tasks found for this date</div>
                    <div className="text-sm text-gray-500">Try selecting another date</div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
