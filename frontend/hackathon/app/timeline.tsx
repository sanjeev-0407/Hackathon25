"use client";

import { useState, useEffect } from "react";
import React from "react";

interface TimelineItem {
  time: string | null;
  taskType: "To Do" | "Event" | "task" | "event" | "note" | "emotion" | "subnote";
  content: string;
  status: string;
  subcontent?: string[];
}

interface TimelineData {
  date: string;
  day: string;
  items: TimelineItem[];
}

interface TimelineProps {
  onNavigateToChat: () => void;
  onNavigateToAnalytics: () => void;
  onNavigateToCalendar: () => void;
  onBack: () => void;
}

export default function Timeline({ onNavigateToChat, onNavigateToAnalytics, onNavigateToCalendar, onBack }: TimelineProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string>("26-11-2025");
  const [timelineData, setTimelineData] = useState<TimelineData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"To Do" | "Event">("To Do");

  useEffect(() => {
    fetchTimelineData();
  }, [selectedDate]);

  const fetchTimelineData = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("http://localhost:5000/hackathon/table", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          date: selectedDate,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to fetch timeline data");
      }

      const data = await response.json();
      if (data.table) {
        setTimelineData(data.table);
      } else {
        setTimelineData(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
      setTimelineData(null);
    } finally {
      setLoading(false);
    }
  };

  const getStatusIcon = (status: string) => {
    const statusLower = status?.toLowerCase() || "";
    if (statusLower.includes("completed")) {
      return "✓";
    }
    if (statusLower.includes("in_progress") || statusLower === "in progress") {
      return "⟳";
    }
    if (statusLower.includes("scheduled") || statusLower === "pending") {
      return "○";
    }
    return "○";
  };

  const getStatusLabel = (status: string) => {
    const statusLower = status?.toLowerCase() || "";
    if (statusLower.includes("completed")) {
      return "Completed";
    }
    if (statusLower.includes("in_progress") || statusLower === "in progress") {
      return "In Progress";
    }
    if (statusLower.includes("scheduled")) {
      return "Scheduled";
    }
    if (statusLower === "pending") {
      return "Pending";
    }
    return "To Do";
  };

  const getCardColor = (taskType: string, status: string) => {
    const taskTypeLower = taskType?.toLowerCase() || "";
    const statusLower = status?.toLowerCase() || "";
    
    // Check if it's an Event first, then check status
    if (taskTypeLower === "event" || taskType === "Event") {
      if (statusLower.includes("completed") || statusLower === "event completed") {
        return "bg-green-200/70"; // Event completed - green
      }
      if (statusLower === "pending") {
        return "bg-purple-200/70"; // Event pending - purple (different color)
      }
      return "bg-blue-200/70"; // Event other statuses - blue
    }
    
    // For To Do items
    if (statusLower.includes("completed") || statusLower === "to do completed") {
      return "bg-green-200/70"; // To Do completed - green
    }
    if (statusLower.includes("in_progress") || statusLower === "in progress") {
      return "bg-yellow-200/70"; // To Do in progress - yellow
    }
    if (statusLower === "pending") {
      return "bg-orange-200/70"; // To Do pending - orange
    }
    return "bg-pink-200/70"; // Default - pink
  };

  // Filter items based on view mode (To Do or Event)
  const filteredItems = timelineData?.items.filter(item => {
    const taskType = item.taskType || "";
    if (viewMode === "To Do") {
      return taskType === "To Do" || taskType.toLowerCase() === "todo" || taskType === "task";
    } else {
      return taskType === "Event" || taskType.toLowerCase() === "event";
    }
  }) || [];

  // Group items by time and separate today/tomorrow
  const itemsWithTime = filteredItems.filter(item => item.time) || [];
  const itemsWithoutTime = filteredItems.filter(item => !item.time) || [];
  
  // Convert time strings to minutes for proper sorting and positioning
  const timeToMinutes = (timeStr: string): number => {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + (minutes || 0);
  };

  // Get unique times and sort them by actual time value
  const times = Array.from(new Set(itemsWithTime.map(item => item.time).filter(Boolean)))
    .sort((a, b) => timeToMinutes(a!) - timeToMinutes(b!));
  
  // Calculate position percentage for a given time (with padding on sides)
  const getTimePosition = (time: string): number => {
    if (times.length === 0) return 50;
    if (times.length === 1) return 50;
    
    const timeMinutes = timeToMinutes(time);
    const firstTime = timeToMinutes(times[0]!);
    const lastTime = timeToMinutes(times[times.length - 1]!);
    
    if (lastTime === firstTime) return 50;
    
    // Map to range with padding: 10% to 90% (10% gap on each side)
    const rawPosition = ((timeMinutes - firstTime) / (lastTime - firstTime));
    const position = 10 + (rawPosition * 80); // Scale to 10%-90% range
    return Math.max(10, Math.min(90, position));
  };

  // Parse date to get today and tomorrow
  const parseDate = (dateStr: string) => {
    const [day, month, year] = dateStr.split("-");
    return new Date(`${year}-${month}-${day}`);
  };

  const todayDate = timelineData ? parseDate(timelineData.date) : new Date();
  const tomorrowDate = new Date(todayDate);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);

  const formatDateHeader = (date: Date, label: string) => {
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${label}, ${months[date.getMonth()]} ${date.getDate()}`;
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
            onClick={onNavigateToAnalytics}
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
                d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
              />
            </svg>
            <span className="text-sm font-medium">Analytics</span>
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

          {/* Date Selector */}
          <div className="pt-2">
            <label className="text-xs font-semibold text-gray-600 mb-1 block">Select Date</label>
            <input
              type="text"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              placeholder="DD-MM-YYYY"
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900"
            />
          </div>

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

      {/* Main Timeline Content */}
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
            <h1 className="text-lg font-semibold">Timeline View</h1>
          </div>
        </div>

        {/* Timeline Content */}
        <div className="flex-1 overflow-y-auto bg-[#f9f7f2]" style={{
          backgroundImage: 'radial-gradient(#d1d1d1 1px, transparent 1px)',
          backgroundSize: '20px 20px',
          fontFamily: 'var(--font-caveat)'
        }}>
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-lg">Loading...</div>
            </div>
          ) : error ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-lg text-red-500">Error: {error}</div>
            </div>
          ) : !timelineData ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-lg">No data found for this date</div>
            </div>
          ) : (
            <div className="max-w-7xl mx-auto px-4 py-2 relative transition-all duration-500 ease-in-out">
              {/* Toggle Button and Date Headers */}
              <div className="mb-3 space-y-3">
                {/* Toggle Button */}
                <div className="flex justify-center">
                  <div className="bg-white/80 backdrop-blur-sm rounded-2xl p-1 shadow-lg border border-gray-300/50 inline-flex">
                    <button
                      onClick={() => setViewMode("To Do")}
                      className={`px-6 py-2 rounded-xl text-sm font-semibold transition-all duration-300 ${
                        viewMode === "To Do"
                          ? "bg-blue-500 text-white shadow-md"
                          : "text-gray-600 hover:bg-gray-100"
                      }`}
                    >
                      To Do
                    </button>
                    <button
                      onClick={() => setViewMode("Event")}
                      className={`px-6 py-2 rounded-xl text-sm font-semibold transition-all duration-300 ${
                        viewMode === "Event"
                          ? "bg-purple-500 text-white shadow-md"
                          : "text-gray-600 hover:bg-gray-100"
                      }`}
                    >
                      Event
                    </button>
                  </div>
                </div>
                
                {/* Date Headers */}
                <div className="flex justify-between">
                  <div className="bg-blue-200/70 backdrop-blur-sm rounded-2xl px-4 py-2 text-lg font-semibold shadow-lg border border-blue-300/50">
                    {formatDateHeader(todayDate, "Today")}
                  </div>
                  <button
                    onClick={() => {
                      const tomorrowStr = `${tomorrowDate.getDate().toString().padStart(2, '0')}-${(tomorrowDate.getMonth() + 1).toString().padStart(2, '0')}-${tomorrowDate.getFullYear()}`;
                      setSelectedDate(tomorrowStr);
                      // Smooth scroll to top
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="bg-green-200/70 backdrop-blur-sm rounded-2xl px-4 py-2 text-lg font-semibold shadow-lg border border-green-300/50 hover:bg-green-300/70 transition-all duration-300 cursor-pointer"
                  >
                    {formatDateHeader(tomorrowDate, "Tomorrow")}
                  </button>
                </div>
              </div>

              {/* Timeline Container */}
              <div className="relative transition-all duration-500 ease-in-out" style={{ minHeight: '400px', height: '400px' }}>
                {/* Timeline Line - Centered in the middle with gaps on sides */}
                <div 
                  className="absolute" 
                  style={{ 
                    top: '50%', 
                    left: '10%',
                    right: '10%',
                    transform: 'translateY(-50%)',
                    height: '100px',
                    zIndex: 10
                  }}
                >
                  {/* Wavy Timeline Line */}
                  <svg 
                    className="w-full" 
                    viewBox="0 0 1000 100" 
                    preserveAspectRatio="none" 
                    style={{ height: '100px', overflow: 'visible' }}
                  >
                    <path
                      d="M 0,50 Q 200,30 400,50 T 800,50 T 1000,50"
                      fill="none"
                      stroke="#7dd3fc"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>

                {/* Time Markers Below Timeline Line */}
                <div 
                  className="absolute left-0 right-0" 
                  style={{ 
                    top: '50%',
                    transform: 'translateY(50px)',
                    zIndex: 15
                  }}
                >
                  {times.map((time, index) => {
                    const position = getTimePosition(time!);
                    return (
                      <div
                        key={index}
                        className="absolute flex flex-col items-center"
                        style={{ 
                          left: `${position}%`, 
                          transform: 'translateX(-50%)'
                        }}
                      >
                        <div className="text-sm font-semibold text-gray-700" style={{ fontFamily: 'var(--font-caveat)' }}>
                          {time}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Items Above Timeline Line */}
                <div 
                  className="absolute left-0 right-0" 
                  style={{ 
                    top: '0',
                    height: '50%',
                    zIndex: 20
                  }}
                >
                  {itemsWithTime.map((item, globalIndex) => {
                    // Only show even-indexed items above (0, 2, 4...)
                    if (globalIndex % 2 !== 0) return null;
                    
                    const position = getTimePosition(item.time!);
                    // Calculate vertical offset for items at same position that are also above
                    const itemsAtSamePositionAbove = itemsWithTime.filter((i, idx) => 
                      i.time === item.time && idx < globalIndex && idx % 2 === 0
                    );
                    const verticalOffset = itemsAtSamePositionAbove.length * 120;
                    
                    return (
                      <div
                        key={`above-${globalIndex}`}
                        className="absolute"
                        style={{
                          left: `${position}%`,
                          bottom: `${verticalOffset + 20}px`,
                          transform: 'translateX(-50%)',
                          maxWidth: '260px',
                          minWidth: '200px'
                        }}
                      >
                        <div className={`${getCardColor(item.taskType, item.status)} backdrop-blur-md rounded-2xl p-3 shadow-xl border border-white/60`}>
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className="text-sm">{getStatusIcon(item.status)}</span>
                            <span className="text-xs font-semibold" style={{ fontFamily: 'var(--font-caveat)' }}>
                              {getStatusLabel(item.status)}
                            </span>
                          </div>
                          <div className="text-sm font-medium mb-1" style={{ fontFamily: 'var(--font-caveat)' }}>
                            {item.content}
                          </div>
                          <div className="text-xs text-gray-600" style={{ fontFamily: 'var(--font-caveat)' }}>
                            {item.time}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Items Below Timeline Line */}
                <div 
                  className="absolute left-0 right-0" 
                  style={{ 
                    top: '50%',
                    height: '50%',
                    zIndex: 20
                  }}
                >
                  {itemsWithTime.map((item, globalIndex) => {
                    // Only show odd-indexed items below (1, 3, 5...)
                    if (globalIndex % 2 === 0) return null;
                    
                    const position = getTimePosition(item.time!);
                    // Calculate vertical offset for items at same position that are also below
                    const itemsAtSamePositionBelow = itemsWithTime.filter((i, idx) => 
                      i.time === item.time && idx < globalIndex && idx % 2 === 1
                    );
                    const verticalOffset = itemsAtSamePositionBelow.length * 120;
                    
                    return (
                      <div
                        key={`below-${globalIndex}`}
                        className="absolute"
                        style={{
                          left: `${position}%`,
                          top: `${verticalOffset + 20}px`,
                          transform: 'translateX(-50%)',
                          maxWidth: '260px',
                          minWidth: '200px'
                        }}
                      >
                        <div className={`${getCardColor(item.taskType, item.status)} backdrop-blur-md rounded-2xl p-3 shadow-xl border border-white/60`}>
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className="text-sm">{getStatusIcon(item.status)}</span>
                            <span className="text-xs font-semibold" style={{ fontFamily: 'var(--font-caveat)' }}>
                              {getStatusLabel(item.status)}
                            </span>
                          </div>
                          <div className="text-sm font-medium mb-1" style={{ fontFamily: 'var(--font-caveat)' }}>
                            {item.content}
                          </div>
                          <div className="text-xs text-gray-600" style={{ fontFamily: 'var(--font-caveat)' }}>
                            {item.time}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Items Without Time */}
              {itemsWithoutTime.length > 0 && (
                <div className="mt-4 pt-3 border-t border-gray-300">
                  <div className="text-lg font-semibold mb-3" style={{ fontFamily: 'var(--font-caveat)' }}>
                    Unscheduled Items
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {itemsWithoutTime.map((item, index) => (
                      <div
                        key={`no-time-${index}`}
                        className={`${getCardColor(item.taskType, item.status)} backdrop-blur-sm rounded-2xl p-3 shadow-lg border border-white/50`}
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm">{getStatusIcon(item.status)}</span>
                          <span className="text-xs font-semibold" style={{ fontFamily: 'var(--font-caveat)' }}>
                            {getStatusLabel(item.status)}
                          </span>
                        </div>
                        <div className="text-sm font-medium" style={{ fontFamily: 'var(--font-caveat)' }}>
                          {item.content}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

