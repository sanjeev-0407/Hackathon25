"use client";

import { useState, useRef, useEffect } from "react";
import Analytics from "./analytics";
import Timeline from "./timeline";
import Calendar from "./calendar";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  image?: string;
}

interface Chat {
  id: string;
  title: string;
  messages: Message[];
  createdAt: Date;
}

interface YieldMessage {
  type: string;
  content: string;
  tool_name?: string;
  data?: any;
  timestamp: Date;
}

interface BulletJournalItem {
  time: string;
  symbol: string;
  taskType: "To Do" | "Event" | "Emotion" | "In Progress";
  content: string;
  subcontent: string[];
  status: string;
}

interface BulletJournalDateEntry {
  date: string;
  day: string;
  Page: number;
  items: BulletJournalItem[];
  Habit: string;
  Emotion: string;
}

interface BulletJournalData {
  [date: string]: BulletJournalDateEntry[];
}

export default function Home() {
  const [showChat, setShowChat] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [showTimeline, setShowTimeline] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [yieldMessages, setYieldMessages] = useState<YieldMessage[]>([]);
  const [yieldPanelExpanded, setYieldPanelExpanded] = useState(false);
  const [currentAssistantMessageId, setCurrentAssistantMessageId] = useState<string | null>(null);
  const [thinkingStartTime, setThinkingStartTime] = useState<number | null>(null);
  const [thinkingSeconds, setThinkingSeconds] = useState(0);

  // Get the current thinking status based on elapsed time
  const getThinkingStatus = () => {
    if (!thinkingStartTime || !uploading) return null;
    const elapsed = thinkingSeconds; // Use thinkingSeconds which updates every second
    
    if (elapsed < 3) return "Planning...";
    if (elapsed < 6) return "Thinking...";
    if (elapsed < 9) return "Fetching...";
    return "Almost done..."; // Stays on "Almost done..." after 9 seconds
  };
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editedData, setEditedData] = useState<BulletJournalData | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingMessageId, setSavingMessageId] = useState<string | null>(null);
  const [todayTasks, setTodayTasks] = useState<any[]>([]);
  const [loadingTodayTasks, setLoadingTodayTasks] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  const handleCameraCapture = async () => {
    try {
      // Request camera access
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' } // Use back camera if available
      });
      setCameraStream(stream);
      setShowCamera(true);

      // Wait for video element to be available
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 100);
    } catch (error) {
      console.error('Error accessing camera:', error);
      alert('Unable to access camera. Please check permissions and try again.');
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');

    if (!context) return;

    // Set canvas size to video size
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    // Draw video frame to canvas
    context.drawImage(video, 0, 0);

    // Convert canvas to blob
    canvas.toBlob((blob) => {
      if (blob) {
        // Create a File object from the blob
        const file = new File([blob], 'camera-capture.jpg', { type: 'image/jpeg' });

        // Close camera and upload
        closeCamera();
        handleImageUpload(file);
      }
    }, 'image/jpeg', 0.8);
  };

  const closeCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
    setShowCamera(false);
  };

  // Handle escape key to close camera
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showCamera) {
        closeCamera();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [showCamera]);

  // Cleanup camera stream on unmount
  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [cameraStream]);

  // Fetch today's tasks
  useEffect(() => {
    const fetchTodayTasks = async () => {
      if (showChat) return; // Don't fetch if chat is open
      
      setLoadingTodayTasks(true);
      try {
        const today = new Date();
        const formattedDate = `${today.getDate().toString().padStart(2, '0')}-${(today.getMonth() + 1).toString().padStart(2, '0')}-${today.getFullYear()}`;
        console.log("Fetching tasks for date:", formattedDate);
        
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
          console.log("Fetched table data:", data);
          if (data.table && data.table.items) {
            console.log("Items found:", data.table.items);
            // Filter for "To Do" items (show all "To Do" items regardless of status)
            const todoTasks = data.table.items.filter((item: any) => {
              // Check if it's a "To Do" type (case-insensitive)
              const taskType = item.taskType || "";
              const isToDoType = taskType === "To Do" || 
                                taskType.toLowerCase() === "todo" || 
                                taskType.toLowerCase() === "to do" ||
                                taskType === "task";
              console.log(`Item: ${item.content}, taskType: ${taskType}, isToDo: ${isToDoType}`);
              return isToDoType;
            });
            console.log("Filtered todo tasks:", todoTasks);
            setTodayTasks(todoTasks);
          } else {
            console.log("No table or items found");
            setTodayTasks([]);
          }
        } else {
          console.log("Response not OK:", response.status);
          setTodayTasks([]);
        }
      } catch (err) {
        console.error("Error fetching today's tasks:", err);
        setTodayTasks([]);
      } finally {
        setLoadingTodayTasks(false);
      }
    };

    fetchTodayTasks();
  }, [showChat]);

  // Update thinking seconds timer - updates every second to change status
  useEffect(() => {
    if (thinkingStartTime && uploading) {
      const interval = setInterval(() => {
        setThinkingSeconds(Math.floor((Date.now() - thinkingStartTime) / 1000));
      }, 1000); // Update every second to change status text
      return () => clearInterval(interval);
    } else {
      setThinkingSeconds(0);
    }
  }, [thinkingStartTime, uploading]);

  // Auto-scroll with animation
  useEffect(() => {
    if (messagesEndRef.current && messagesContainerRef.current) {
      const scrollToBottom = () => {
        messagesContainerRef.current?.scrollTo({
          top: messagesContainerRef.current.scrollHeight,
          behavior: 'smooth'
        });
      };
      
      // Small delay to ensure DOM is updated
      const timeoutId = setTimeout(scrollToBottom, 100);
      return () => clearTimeout(timeoutId);
    }
  }, [messages, yieldMessages, uploading, loading]);

  const createNewChat = () => {
    const newChat: Chat = {
      id: Date.now().toString(),
      title: "New chat",
      messages: [],
      createdAt: new Date(),
    };
    setChats([newChat, ...chats]);
    setActiveChatId(newChat.id);
    setMessages([]);
  };

  const selectChat = (chatId: string) => {
    setActiveChatId(chatId);
    const chat = chats.find((c) => c.id === chatId);
    if (chat) {
      setMessages(chat.messages);
    }
  };

  // Function to crop image and remove empty space on the right
  const cropImageRight = (file: File): Promise<File> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        if (!ctx) {
          reject(new Error('Could not get canvas context'));
          return;
        }
        
        // Sample pixels from right to left to find content edge
        const sampleWidth = Math.min(50, img.width); // Sample 50px or full width if smaller
        const sampleHeight = img.height;
        const tempCanvas = document.createElement('canvas');
        const tempCtx = tempCanvas.getContext('2d');
        
        if (!tempCtx) {
          reject(new Error('Could not get temp canvas context'));
          return;
        }
        
        tempCanvas.width = img.width;
        tempCanvas.height = img.height;
        tempCtx.drawImage(img, 0, 0);
        
        const imageData = tempCtx.getImageData(0, 0, img.width, img.height);
        const data = imageData.data;
        
        // Find right edge of content by detecting significant color changes
        // Start from right and move left until we find non-gray content
        let rightEdge = img.width;
        const threshold = 20; // Color difference threshold
        const grayThreshold = 30; // How much variation from gray to consider it content
        
        for (let x = img.width - 1; x >= img.width * 0.4; x--) { // Start from right, check at least 40% of width
          let hasContent = false;
          
          // Sample vertical strip
          for (let y = 0; y < img.height; y += 10) { // Sample every 10px vertically
            const idx = (y * img.width + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            
            // Check if pixel is significantly different from gray background
            const avg = (r + g + b) / 3;
            const variation = Math.max(
              Math.abs(r - avg),
              Math.abs(g - avg),
              Math.abs(b - avg)
            );
            
            // Also check if it's not just uniform gray
            if (variation > grayThreshold || Math.abs(avg - 200) > threshold) {
              hasContent = true;
              break;
            }
          }
          
          if (hasContent) {
            rightEdge = Math.min(x + 50, img.width); // Add small padding
            break;
          }
        }
        
        // Crop to detected edge (with some padding)
        const cropWidth = Math.max(rightEdge, img.width * 0.5); // At least keep 50% of width
        canvas.width = cropWidth;
        canvas.height = img.height;
        
        ctx.drawImage(img, 0, 0, cropWidth, img.height, 0, 0, cropWidth, img.height);
        
        canvas.toBlob((blob) => {
          if (blob) {
            const croppedFile = new File([blob], file.name, { type: file.type });
            URL.revokeObjectURL(url);
            resolve(croppedFile);
          } else {
            URL.revokeObjectURL(url);
            reject(new Error('Failed to create cropped image'));
          }
        }, file.type || 'image/jpeg', 0.95);
      };
      
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Failed to load image'));
      };
      
      img.src = url;
    });
  };

  const handleImageUpload = async (file: File) => {
    if (!activeChatId) {
      createNewChat();
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    setUploading(true);
    setYieldMessages([]); // Clear previous yield messages
    setYieldPanelExpanded(false); // Collapse panel initially
    setThinkingStartTime(Date.now()); // Track thinking start time

    try {
      // Crop image to remove empty space on the right
      const croppedFile = await cropImageRight(file);
      
      // Create preview URL from cropped image
      const imageUrl = URL.createObjectURL(croppedFile);

    // Add user message with image immediately
    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: "",
      image: imageUrl,
    };

    // Create assistant message placeholder for streaming
    const assistantMessageId = (Date.now() + 1).toString();
    const assistantMessage: Message = {
      id: assistantMessageId,
      role: "assistant",
      content: "",
    };

    const newMessages = [...messages, userMessage, assistantMessage];
    setMessages(newMessages);
      setCurrentAssistantMessageId(assistantMessageId); // Set the current assistant message ID for the indicator

      const formData = new FormData();
      formData.append("image", croppedFile);

      // Use fetch for regular JSON response
      const response = await fetch("http://localhost:5000/hackathon/upload_image", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: `HTTP error! status: ${response.status}` }));
        alert(`Error: ${errorData.error || `HTTP error! status: ${response.status}`}`);
        setUploading(false);
        setCurrentAssistantMessageId(null);
        setThinkingStartTime(null);
        return;
      }

      const data = await response.json();
      
      if (data.error) {
        alert(`Error: ${data.error}`);
        setUploading(false);
        setCurrentAssistantMessageId(null);
        setThinkingStartTime(null);
        return;
      }

      // Update the assistant message with the full content
      const fullContent = data.content || "";
      setMessages((prevMessages) =>
        prevMessages.map((msg) =>
          msg.id === assistantMessageId
            ? { ...msg, content: fullContent }
            : msg
        )
      );

      // Update chat with final message
      const currentChatId = activeChatId || chats[0]?.id;
      if (currentChatId) {
        setChats((prevChats) =>
          prevChats.map((chat) =>
            chat.id === currentChatId
              ? {
                  ...chat,
                  messages: chat.messages.map((msg) =>
                    msg.id === assistantMessageId
                      ? { ...msg, content: fullContent }
                      : msg
                  ),
                  title:
                    fullContent.length > 0
                      ? fullContent.substring(0, 50) + (fullContent.length > 50 ? "..." : "")
                      : chat.title,
                }
              : chat
          )
        );
      }
      
      setUploading(false);
      setCurrentAssistantMessageId(null);
      setThinkingStartTime(null);
    } catch (error) {
      alert(`Error processing image: ${error instanceof Error ? error.message : "Unknown error"}. Make sure the backend is running.`);
      console.error("Error:", error);
      setUploading(false);
      setCurrentAssistantMessageId(null);
      setThinkingStartTime(null);
    }
  };

  const handleSendMessage = async () => {
    if (!input.trim() || loading) return;

    if (!activeChatId) {
      createNewChat();
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input,
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("http://localhost:5000/hackathon/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: input,
          history: messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const data = await res.json();
      if (data.error) {
        alert(`Error: ${data.error}`);
        return;
      }

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: data.message,
      };

      const updatedMessages = [...newMessages, assistantMessage];
      setMessages(updatedMessages);

      // Update chat
      const currentChatId = activeChatId || chats[0]?.id;
      if (currentChatId) {
        setChats(
          chats.map((chat) =>
            chat.id === currentChatId
              ? {
                  ...chat,
                  messages: updatedMessages,
                  title:
                    updatedMessages.length === 2
                      ? input.substring(0, 50) + (input.length > 50 ? "..." : "")
                      : chat.title,
                }
              : chat
          )
        );
      }
    } catch (error) {
      alert("Error sending message. Make sure the backend is running.");
      console.error("Error:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleEditMessage = (messageId: string, currentContent: string) => {
    try {
      const jsonMatch = currentContent.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (typeof parsed === 'object' && !Array.isArray(parsed)) {
          // Deep clone the data
          setEditedData(JSON.parse(JSON.stringify(parsed)));
          setEditingMessageId(messageId);
          return;
        }
      }
    } catch (e) {
      console.error("Error parsing content for edit:", e);
    }
    alert("Unable to parse content for editing");
  };

  const handleCancelEdit = () => {
    setEditingMessageId(null);
    setEditedData(null);
  };

  const handleUpdateItem = (dateKey: string, entryIndex: number, itemIndex: number, field: string, value: any) => {
    if (!editedData) return;
    
    const newData = { ...editedData };
    if (newData[dateKey] && newData[dateKey][entryIndex]) {
      const newEntries = [...newData[dateKey]];
      const entry = { ...newEntries[entryIndex] };
      const newItems = [...entry.items];
      
      if (newItems[itemIndex]) {
      newItems[itemIndex] = { ...newItems[itemIndex], [field]: value };
        entry.items = newItems;
        newEntries[entryIndex] = entry;
        newData[dateKey] = newEntries;
      setEditedData(newData);
      }
    }
  };

  const handleDeleteItem = (dateKey: string, entryIndex: number, itemIndex: number) => {
    if (!editedData) return;
    
    const newData = { ...editedData };
    if (newData[dateKey] && newData[dateKey][entryIndex]) {
      const newEntries = [...newData[dateKey]];
      const entry = { ...newEntries[entryIndex] };
      const newItems = entry.items.filter((_, idx) => idx !== itemIndex);
      
      if (newItems.length === 0) {
        // Remove entry if no items left
        const filteredEntries = newEntries.filter((_, idx) => idx !== entryIndex);
        if (filteredEntries.length === 0) {
        delete newData[dateKey];
      } else {
          newData[dateKey] = filteredEntries;
        }
      } else {
        entry.items = newItems;
        newEntries[entryIndex] = entry;
        newData[dateKey] = newEntries;
      }
      setEditedData(newData);
    }
  };

  const isBulletJournalMessage = (content: string) => {
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const testParse = JSON.parse(jsonMatch[0]);
        return typeof testParse === 'object' && !Array.isArray(testParse) && Object.keys(testParse).length > 0;
      }
    } catch (e) {
      // Not JSON
    }
    return false;
  };

  const handleDirectSaveMessage = async (messageId: string) => {
    const message = messages.find(msg => msg.id === messageId);
    if (!message || !message.content) {
      alert("No data to save");
      return;
    }

    setSavingMessageId(messageId);
    try {
      const response = await fetch("http://localhost:5000/hackathon/store_documents", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content: message.content,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: `HTTP error! status: ${response.status}` }));
        alert(`Error saving: ${errorData.error || `HTTP error! status: ${response.status}`}`);
        return;
      }

      const data = await response.json();
      alert("Data saved successfully!");

    } catch (error) {
      console.error("Error saving:", error);
      alert("Error saving data. Please try again.");
    } finally {
      setSavingMessageId(null);
    }
  };

  const handleSaveMessage = async (messageId: string) => {
    if (!editedData) {
      alert("No data to save");
      return;
    }

    setSaving(true);
    try {
      // Clean the data - new structure already has correct format
      const cleanedData: BulletJournalData = { ...editedData };
      
      const jsonContent = JSON.stringify(cleanedData);
      
      const response = await fetch("http://localhost:5000/hackathon/store_documents", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content: jsonContent,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: `HTTP error! status: ${response.status}` }));
        alert(`Error saving: ${errorData.error || `HTTP error! status: ${response.status}`}`);
        return;
      }

      const data = await response.json();
      
      // Update the message with edited content
      setMessages((prevMessages) =>
        prevMessages.map((msg) =>
          msg.id === messageId
            ? { ...msg, content: jsonContent }
            : msg
        )
      );

      // Update chat
      const currentChatId = activeChatId || chats[0]?.id;
      if (currentChatId) {
        setChats((prevChats) =>
          prevChats.map((chat) =>
            chat.id === currentChatId
              ? {
                  ...chat,
                  messages: chat.messages.map((msg) =>
                    msg.id === messageId
                      ? { ...msg, content: jsonContent }
                      : msg
                  ),
                }
              : chat
          )
        );
      }

      setEditingMessageId(null);
      setEditedData(null);
      alert("Documents saved successfully!");
    } catch (error) {
      alert("Error saving documents. Make sure the backend is running.");
      console.error("Error:", error);
    } finally {
      setSaving(false);
    }
  };

  const activeChat = chats.find((c) => c.id === activeChatId);

  // Calendar view
  if (showCalendar) {
    return (
      <Calendar
        onBack={() => setShowCalendar(false)}
        onNavigateToChat={() => {
          setShowCalendar(false);
          setShowChat(true);
        }}
        onNavigateToTimeline={() => {
          setShowCalendar(false);
          setShowTimeline(true);
        }}
        onNavigateToAnalytics={() => {
          setShowCalendar(false);
          setShowAnalytics(true);
        }}
      />
    );
  }

  // Timeline view
  if (showTimeline) {
    return (
      <Timeline
        onBack={() => setShowTimeline(false)}
        onNavigateToChat={() => {
          setShowTimeline(false);
          setShowChat(true);
        }}
        onNavigateToAnalytics={() => {
          setShowTimeline(false);
          setShowAnalytics(true);
        }}
        onNavigateToCalendar={() => {
          setShowTimeline(false);
          setShowCalendar(true);
        }}
      />
    );
  }

  // Analytics view
  if (showAnalytics) {
    return (
      <Analytics 
        onBack={() => setShowAnalytics(false)} 
        onNavigateToChat={() => {
          setShowAnalytics(false);
          setShowChat(true);
        }}
        onNavigateToTimeline={() => {
          setShowAnalytics(false);
          setShowTimeline(true);
        }}
        onNavigateToCalendar={() => {
          setShowAnalytics(false);
          setShowCalendar(true);
        }}
      />
    );
  }

  // Homepage view
  if (!showChat) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-green-50 to-yellow-50 relative overflow-hidden">
        {/* Frosted glass background effect */}
        <div className="absolute inset-0 backdrop-blur-sm bg-white/30"></div>
        
        {/* Content */}
        <div className="relative z-10 flex flex-col items-center justify-center min-h-screen px-4 py-12">
          {/* Sticky Note - Today's Tasks */}
          <div className="fixed top-6 right-6 z-20 w-72 md:w-80 bg-yellow-100 rounded-lg shadow-2xl p-4 transform rotate-1 border-2 border-yellow-300 hover:rotate-0 transition-transform duration-300" style={{ fontFamily: 'var(--font-caveat)' }}>
            <div className="flex items-center justify-between mb-3 border-b border-yellow-300 pb-2">
              <h3 className="text-xl font-bold text-gray-800">Today's Tasks</h3>
              <div className="w-6 h-6 bg-yellow-200 rounded-full flex items-center justify-center shadow-sm">
                <svg className="w-4 h-4 text-yellow-700" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" />
                </svg>
              </div>
            </div>
            <div className="space-y-2 min-h-[100px] max-h-[200px] overflow-y-auto">
              {loadingTodayTasks ? (
                <div className="text-sm text-gray-600 text-center py-4">Loading...</div>
              ) : todayTasks.length > 0 ? (
                <ul className="space-y-2">
                  {todayTasks.map((task, index) => (
                    <li key={index} className="flex flex-col gap-1 text-sm text-gray-700 bg-yellow-50 p-2 rounded">
                      <div className="flex items-start gap-2">
                        <span className="text-yellow-600 mt-0.5 font-bold">○</span>
                        <div className="flex-1">
                          <span className="font-medium">{task.content}</span>
                          {task.time && (
                            <span className="text-xs text-gray-500 ml-2">({task.time})</span>
                          )}
                        </div>
                      </div>
                      {task.subcontent && task.subcontent.length > 0 && (
                        <div className="ml-5 text-xs text-gray-600">
                          {task.subcontent.map((sub: string, subIndex: number) => (
                            <div key={subIndex}>• {sub}</div>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-sm text-gray-600 text-center py-4 italic bg-yellow-50 p-3 rounded">
                  Don't give up champ, get some todo
                </div>
              )}
            </div>
          </div>

          {/* Header */}
          <div className="mb-12">
            <div className="flex items-center justify-center gap-2 mb-2">
              <svg className="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
              <h1 className="text-3xl font-bold text-gray-800" style={{ fontFamily: 'cursive' }}>
                BUJO Mate
              </h1>
            </div>
          </div>

          {/* Central Visual */}
          <div className="mb-12 flex items-center justify-center gap-8 max-w-4xl flex-wrap">
            {/* Physical Journal */}
            <div className="bg-white/80 backdrop-blur-md rounded-lg shadow-xl p-4 border border-white/50 overflow-hidden">
              <img 
                src="/assets/written_journal.jpg" 
                alt="Written Journal" 
                className="w-64 h-80 object-contain rounded-lg shadow-md"
              />
            </div>

            {/* Connection Line - Whirling Arrow */}
            <div className="flex items-center justify-center">
              <div className="relative w-16 h-16">
                <svg 
                  className="w-full h-full text-blue-500 animate-spin"
                  fill="none" 
                  stroke="currentColor" 
                  viewBox="0 0 24 24"
                  style={{ animationDuration: '2s' }}
                >
                  <path 
                    strokeLinecap="round" 
                    strokeLinejoin="round" 
                    strokeWidth={2.5} 
                    d="M13 10V3L4 14h7v7l9-11h-7z"
                  />
                </svg>
                {/* Additional circular arrow for whirling effect */}
                <svg 
                  className="absolute inset-0 w-full h-full text-green-400 animate-spin"
                  fill="none" 
                  stroke="currentColor" 
                  viewBox="0 0 24 24"
                  style={{ animationDuration: '1.5s', animationDirection: 'reverse' }}
                >
                  <path 
                    strokeLinecap="round" 
                    strokeLinejoin="round" 
                    strokeWidth={1.5} 
                    d="M4 4v5h5M4 9l5-5M20 20v-5h-5M20 15l-5 5"
                    opacity="0.6"
                  />
                </svg>
              </div>
            </div>

            {/* Digital Dashboard */}
            <div className="bg-white/80 backdrop-blur-md rounded-lg shadow-xl p-4 border border-white/50 overflow-hidden">
              <img 
                src="/assets/anaytics.jpg" 
                alt="Analytics Dashboard" 
                className="w-64 h-80 object-contain rounded-lg shadow-md"
              />
            </div>
          </div>

          {/* Main Heading */}
          <div className="text-center mb-4">
            <h2 className="text-5xl font-bold text-gray-900 mb-4">
              Your Bullet Journal, Reimagined.
            </h2>
            <p className="text-xl text-gray-600">
              Instantly convert your handwritten pages into structured, digital insights.
            </p>
          </div>

          {/* Call-to-Action Buttons */}
          <div className="mt-16 flex flex-wrap items-center justify-center gap-6 max-w-4xl">
            {/* Scan Journal Page Button */}
            <button
              onClick={() => setShowChat(true)}
              className="group bg-white/60 backdrop-blur-md rounded-2xl px-8 py-6 border border-white/50 shadow-lg hover:shadow-xl transition-all hover:bg-white/80 flex items-center gap-4 min-w-[240px]"
            >
              <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <div className="flex-1 text-left">
                <div className="text-lg font-semibold text-gray-900">Scan Journal Page</div>
              </div>
              <svg className="w-5 h-5 text-gray-400 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>

            {/* View Dashboard Button */}
            <button 
              onClick={() => setShowAnalytics(true)}
              className="group bg-white/60 backdrop-blur-md rounded-2xl px-8 py-6 border border-white/50 shadow-lg hover:shadow-xl transition-all hover:bg-white/80 flex items-center gap-4 min-w-[240px]"
            >
              <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <div className="flex-1 text-left">
                <div className="text-lg font-semibold text-gray-900">View Dashboard</div>
              </div>
              <svg className="w-5 h-5 text-gray-400 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>

            {/* Open Calendar Button */}
            <button 
              onClick={() => setShowCalendar(true)}
              className="group bg-white/60 backdrop-blur-md rounded-2xl px-8 py-6 border border-white/50 shadow-lg hover:shadow-xl transition-all hover:bg-white/80 flex items-center gap-4 min-w-[240px]"
            >
              <div className="w-12 h-12 bg-yellow-100 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <div className="flex-1 text-left">
                <div className="text-lg font-semibold text-gray-900">Open Calendar</div>
              </div>
              <svg className="w-5 h-5 text-gray-400 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Chat interface
  return (
    <div className="flex h-screen bg-white text-gray-900">
      {/* Sidebar */}
      <div
        className={`${
          sidebarOpen ? "w-64" : "w-0"
        } transition-all duration-300 flex flex-col bg-gray-100 border-r border-gray-300 overflow-hidden`}
      >
        <div className="p-3 space-y-2">
          {/* Navigation Buttons */}
          <button
            onClick={() => {
              setShowChat(false);
              setShowAnalytics(true);
            }}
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
            onClick={() => {
              setShowChat(false);
              setShowTimeline(true);
            }}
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
            onClick={() => {
              setShowChat(false);
              setShowCalendar(true);
            }}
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

          {/* New Chat Button */}
          <button
            onClick={createNewChat}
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
                d="M12 4v16m8-8H4"
              />
            </svg>
            <span className="text-sm font-medium">New chat</span>
          </button>

          {/* Search Chats */}
          <div className="relative">
            <input
              type="text"
              placeholder="Search chats"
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

        {/* Chat History */}
        <div className="flex-1 overflow-y-auto px-3">
          <div className="text-xs font-semibold text-gray-600 px-3 py-2 uppercase">
            Your chats
          </div>
          <div className="space-y-1">
            {chats.map((chat) => (
              <button
                key={chat.id}
                onClick={() => selectChat(chat.id)}
                className={`w-full text-left px-3 py-2 text-sm rounded-lg transition-colors ${
                  activeChatId === chat.id
                    ? "bg-gray-200"
                    : "hover:bg-gray-200"
                }`}
              >
                <div className="truncate">{chat.title}</div>
              </button>
            ))}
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

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-300 bg-white">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowChat(false)}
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
            <h1 className="text-lg font-semibold">
              {activeChat?.title || "BUJO COMPANION"}
          </h1>
          </div>
          <div className="flex items-center gap-2">
            <button className="p-2 hover:bg-gray-100 rounded-lg">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
              </svg>
            </button>
          </div>
        </div>

        {/* Messages */}
        <div ref={messagesContainerRef} className="flex-1 overflow-y-auto px-4 py-6 bg-white">
          {messages.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <h2 className="text-2xl font-semibold mb-2 text-gray-900">How can I help you today?</h2>
                <p className="text-gray-600">
                  Start a conversation or upload an image to analyze
                </p>
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-6">
              {messages.map((message, index) => {
                // Find the last user message index
                const userMessages = messages.filter(m => m.role === "user");
                const lastUserMessageId = userMessages.length > 0 ? userMessages[userMessages.length - 1]?.id : null;
                const isLastUserMessage = message.role === "user" && message.id === lastUserMessageId;
                
                return (
                <div
                  key={message.id}
                  className={message.role === "user" ? "flex justify-end" : ""}
                >
                  {message.role === "user" ? (
                    // User message with light grey bubble
                    <div className="flex gap-4 justify-end items-start">
                      <div className="max-w-[80%] rounded-2xl px-3 py-2 bg-gray-200 text-gray-900">
                        {message.image && (
                          <img
                            src={message.image}
                            alt="Uploaded"
                            className="max-w-[50%] h-auto rounded-lg mb-2"
                          />
                        )}
                        <div className="whitespace-pre-wrap text-xs">{message.content}</div>
                      </div>
                    </div>
                  ) : (
                    // Assistant message - plain text on white background
                    <div className="text-left">
                      {/* Planning/Thinking indicator - show on left side when uploading */}
                      {uploading && message.role === "assistant" && index === messages.length - 1 && (() => {
                        const status = getThinkingStatus();
                        if (!status) return null;
                        return (
                          <div className="flex items-center gap-2 text-xs text-gray-500 px-3 py-1.5 bg-gray-50 rounded-lg border border-gray-200 mb-3 inline-block">
                            <div className="flex gap-1">
                              <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></div>
                              <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></div>
                              <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></div>
                            </div>
                            <span className="italic">{status}</span>
                          </div>
                        );
                      })()}
                      {/* Show yield messages as "Thought for Xs >" - show before content or while uploading */}
                      {uploading && yieldMessages.length > 0 && message.id === currentAssistantMessageId && thinkingStartTime && (
                        <div className="mb-3">
                          <button
                            onClick={() => setYieldPanelExpanded(!yieldPanelExpanded)}
                            className="text-left w-full"
                          >
                            <span className="text-sm font-medium text-gray-900">
                              Thought for {thinkingSeconds}s &gt;
                            </span>
                          </button>
                          {yieldPanelExpanded && (
                            <div className="mt-2 space-y-1 text-xs text-gray-600">
                              {yieldMessages.map((msg, index) => (
                                <div key={index} className="py-1">
                                  <div className="text-gray-500">{msg.type}</div>
                                  <div className="text-gray-700">{msg.content}</div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Direct Save button for bullet journal messages (when not in edit mode) */}
                      {message.role === "assistant" && message.content && editingMessageId !== message.id && isBulletJournalMessage(message.content) && (
                        <div className="flex items-center justify-end mb-3">
                          <button
                            onClick={() => handleDirectSaveMessage(message.id)}
                            disabled={savingMessageId === message.id}
                            className="flex items-center gap-2 px-3 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                            {savingMessageId === message.id ? "Saving..." : "Save Data"}
                          </button>
                        </div>
                      )}

                      {/* Save/Cancel buttons when in edit mode */}
                      {editingMessageId === message.id && (
                        <div className="flex items-center justify-end gap-2 mb-3">
                          <button
                            onClick={() => handleSaveMessage(message.id)}
                            disabled={saving}
                            className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                            {saving ? "Saving..." : "Save"}
                          </button>
                          <button
                            onClick={handleCancelEdit}
                            disabled={saving}
                            className="px-3 py-1.5 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                      {/* Edit button for bullet journal messages (when not in edit mode) */}
                      {message.content && editingMessageId !== message.id && (() => {
                        // Check if it's JSON (Bullet Journal data)
                        let isBulletJournal = false;
                        try {
                          const jsonMatch = message.content.match(/\{[\s\S]*\}/);
                          if (jsonMatch) {
                            const testParse = JSON.parse(jsonMatch[0]);
                            if (typeof testParse === 'object' && !Array.isArray(testParse)) {
                              isBulletJournal = true;
                            }
                          }
                        } catch (e) {
                          // Not JSON
                        }

                        if (isBulletJournal) {
                          return (
                            <div className="flex items-center justify-end mb-2">
                              <button
                                onClick={() => handleEditMessage(message.id, message.content)}
                                className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
                                title="Edit content"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                                </svg>
                                Edit
                              </button>
                            </div>
                          );
                        }
                        return null;
                      })()}
                      {/* Actual content - check if it's JSON or plain text */}
                      {message.content && (() => {
                        // Use editedData if in edit mode, otherwise parse from message content
                        let parsedData: BulletJournalData | null = null;
                        
                        if (editingMessageId === message.id && editedData) {
                          parsedData = editedData;
                        } else {
                          try {
                            // Try to parse the content as JSON
                            let contentToParse = message.content;
                            
                            // If content is a JSON string, parse it first
                            if (typeof contentToParse === 'string' && contentToParse.trim().startsWith('{')) {
                              const jsonMatch = contentToParse.match(/\{[\s\S]*\}/);
                            if (jsonMatch) {
                              parsedData = JSON.parse(jsonMatch[0]);
                                // Validate it's our Bullet Journal format (object with date keys)
                              if (typeof parsedData !== 'object' || Array.isArray(parsedData)) {
                                parsedData = null;
                              }
                              }
                            } else if (typeof contentToParse === 'object') {
                              // Already parsed
                              parsedData = contentToParse;
                            }
                          } catch (e) {
                            console.error("Error parsing JSON:", e);
                            // Not valid JSON, show as plain text
                            parsedData = null;
                          }
                        }

                        if (parsedData) {
                          const isEditMode = editingMessageId === message.id;
                          
                          // New structure: { "date": [{ date, day, Page, items[], Habit, Emotion }] }
                          // Group by date for display
                          const dateEntries: Array<{ date: string; entry: BulletJournalDateEntry }> = [];
                          
                          Object.entries(parsedData).forEach(([dateKey, entries]) => {
                            // entries is an array of BulletJournalDateEntry
                            if (Array.isArray(entries) && entries.length > 0) {
                              entries.forEach((entry) => {
                                dateEntries.push({
                                  date: dateKey,
                                  entry: entry as BulletJournalDateEntry
                                });
                              });
                            }
                          });

                          // Render structured Bullet Journal data grouped by date
                          return (
                            <div className="space-y-4 max-w-4xl">
                              {dateEntries.map(({ date, entry }, dateIndex) => (
                                <div key={dateIndex} className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                                  {/* Date Header */}
                                  <div className="flex items-center justify-between mb-3 pb-2 border-b border-gray-200">
                                    <div>
                                      <h3 className="text-lg font-bold text-gray-900">
                                        {entry.day}, {entry.date}
                                      </h3>
                                      <div className="flex items-center gap-3 mt-1 text-xs text-gray-600">
                                        <span>Page {entry.Page}</span>
                                        {entry.Habit && (
                                          <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded">
                                            {entry.Habit}
                                            </span>
                                        )}
                                        {entry.Emotion && (
                                          <span className="px-2 py-0.5 bg-purple-100 text-purple-700 rounded">
                                            {entry.Emotion}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                  </div>

                                  {/* Items List */}
                                  <div className="space-y-2">
                                    {entry.items.map((item, itemIndex) => {
                                      const getStatusColor = () => {
                                        const status = item.status?.toLowerCase() || "";
                                        if (status.includes("completed")) return "bg-green-100 text-green-700";
                                        if (status.includes("pending")) return "bg-yellow-100 text-yellow-700";
                                        if (status.includes("in progress")) return "bg-blue-100 text-blue-700";
                                        return "bg-gray-100 text-gray-600";
                                      };

                                      const getStatusLabel = () => {
                                        const status = item.status || "";
                                        if (status.includes("Completed")) return status;
                                        if (status.includes("Pending")) return "Pending";
                                        if (status.includes("In Progress")) return "In Progress";
                                        return status || "Pending";
                                      };

                                      if (isEditMode) {
                                        return (
                                          <div key={itemIndex} className="flex items-start gap-3 py-2 border-b border-gray-100 last:border-0">
                                            <div className="flex-shrink-0 flex flex-col items-center gap-1">
                                              <span className="text-lg font-bold text-gray-800">
                                                {item.symbol || "•"}
                                            </span>
                                              {item.time && (
                                                <span className="text-xs text-gray-500">{item.time}</span>
                                              )}
                                            </div>
                                            <div className="flex-1 min-w-0 space-y-2">
                                              <input
                                                type="text"
                                                value={item.content || ""}
                                                onChange={(e) => handleUpdateItem(date, 0, itemIndex, "content", e.target.value)}
                                                className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                                                placeholder="Content"
                                                />
                                              <select
                                                value={item.status || "Pending"}
                                                onChange={(e) => handleUpdateItem(date, 0, itemIndex, "status", e.target.value)}
                                                className="w-full text-xs px-2 py-1 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                                              >
                                                <option value="Pending">Pending</option>
                                                <option value="To Do Completed">To Do Completed</option>
                                                <option value="Event Completed">Event Completed</option>
                                                <option value="In Progress">In Progress</option>
                                              </select>
                                            <button
                                                onClick={() => handleDeleteItem(date, 0, itemIndex)}
                                              className="p-1 text-red-500 hover:text-red-700"
                                              title="Delete"
                                            >
                                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                              </svg>
                                            </button>
                                            </div>
                                          </div>
                                        );
                                      }

                                      return (
                                        <div key={itemIndex} className="flex items-start gap-3 py-2 border-b border-gray-100 last:border-0">
                                          <div className="flex-shrink-0 flex flex-col items-center gap-1">
                                            <span className="text-lg font-bold text-gray-800">
                                              {item.symbol || "•"}
                                          </span>
                                            {item.time && (
                                              <span className="text-xs text-gray-500">{item.time}</span>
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
                                              <div className="ml-4 mt-1 space-y-1">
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
                                </div>
                              ))}

                            </div>
                          );
                        } else {
                          // Plain text content
                          return (
                            <div className="whitespace-pre-wrap text-sm text-gray-900 leading-relaxed">
                              {message.content}
                            </div>
                          );
                        }
                      })()}
                    </div>
                  )}
                </div>
              );
              })}
              
              {/* Show planning indicator after messages if uploading and no assistant message exists yet */}
              {uploading && messages.filter(m => m.role === "assistant").length === 0 && (() => {
                const status = getThinkingStatus();
                if (!status) return null;
                return (
                  <div className="text-left">
                    <div className="flex items-center gap-2 text-xs text-gray-500 px-3 py-1.5 bg-gray-50 rounded-lg border border-gray-200 mb-3 inline-block">
                      <div className="flex gap-1">
                        <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></div>
                        <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></div>
                        <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></div>
                      </div>
                      <span className="italic">{status}</span>
                    </div>
                  </div>
                );
              })()}
              
              {loading && (
                <div className="text-left">
                  <div className="flex gap-1">
                    <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></div>
                    <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></div>
                    <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></div>
                  </div>
                </div>
              )}
              {/* Scroll anchor */}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="border-t border-gray-300 p-2 bg-white">
          <div className="max-w-3xl mx-auto">

            <div className="relative flex items-end gap-1.5">
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleImageUpload(file);
                }}
                className="hidden"
                disabled={uploading || loading}
              />
              <div className="flex-1 relative">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder={uploading ? "Processing image..." : "Ask anything"}
                  rows={1}
                  disabled={uploading || loading}
                  className="w-full px-3 py-2 pr-16 text-xs rounded-xl border border-gray-300 bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none max-h-24 disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ minHeight: "36px" }}
                />
                <div className="absolute right-1.5 bottom-1.5 flex items-center gap-1">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading || loading}
                    className="p-1 hover:bg-gray-100 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Upload image"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </button>
                  <button
                    onClick={handleCameraCapture}
                    disabled={uploading || loading}
                    className="p-1 hover:bg-gray-100 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Take photo with camera"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      {/* Camera Icon */}
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </button>
                </div>
              </div>
              <button
                onClick={handleSendMessage}
                disabled={!input.trim() || loading || uploading}
                className="p-2 bg-black text-white rounded-full hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex-shrink-0"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </button>
            </div>

          </div>
        </div>
      </div>

      {/* Camera Modal */}
      {showCamera && (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-4 max-w-md w-full mx-4">
            <div className="relative">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-64 bg-black rounded-lg object-cover"
              />
              <canvas ref={canvasRef} className="hidden" />

              <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 flex gap-4">
                <button
                  onClick={closeCamera}
                  className="px-4 py-2 bg-gray-500 text-white rounded-full hover:bg-gray-600 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={capturePhoto}
                  className="px-4 py-2 bg-blue-500 text-white rounded-full hover:bg-blue-600 transition-colors"
                >
                  Capture
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
