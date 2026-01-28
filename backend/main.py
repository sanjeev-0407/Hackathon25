from flask import Flask, request, jsonify
from flask_cors import CORS
from openai import OpenAI
import base64
import os
from dotenv import load_dotenv
import httpx
from werkzeug.utils import secure_filename
from datetime import datetime
import json
import re
from model import store_document, retrieve_document

# Load environment variables from .env file
load_dotenv()

app = Flask(__name__)
CORS(app)

# Get API key from environment variable
api_key = os.getenv('OPENAI_API_KEY')
if not api_key:
    raise ValueError("OPENAI_API_KEY environment variable is not set. Please set it in a .env file or as an environment variable.")

# Set the API key in environment so OpenAI client can read it automatically
os.environ['OPENAI_API_KEY'] = api_key

# Initialize OpenAI client with a custom httpx client to avoid proxies compatibility issue
# By providing our own http_client, we bypass the SyncHttpxClientWrapper that causes the proxies error
http_client = httpx.Client(timeout=60.0, follow_redirects=True)
client = OpenAI(api_key=api_key, http_client=http_client)

# Create uploads directory if it doesn't exist
UPLOAD_FOLDER = os.path.join(os.path.dirname(__file__), 'uploads')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# Allowed image extensions
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

@app.route('/hackathon/upload_image', methods=['POST'])
def upload_image():
    # Check if file is present in the request
    if 'image' not in request.files:
        return jsonify({"error": "No image file provided"}), 400
    
    file = request.files['image']
    
    # Check if file is selected
    if file.filename == '':
        return jsonify({"error": "No file selected"}), 400
    
    # Check if file type is allowed
    if not allowed_file(file.filename):
        return jsonify({"error": "Invalid file type. Allowed types: png, jpg, jpeg, gif, webp"}), 400
    
    try:
        # Generate unique filename with timestamp
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        original_filename = secure_filename(file.filename)
        filename = f"{timestamp}_{original_filename}"
        filepath = os.path.join(UPLOAD_FOLDER, filename)
        
        # Save the file to uploads folder
        file.save(filepath)
        print(f"Image saved to: {filepath}")
        
        # Read the saved file and convert to base64 for OpenAI
        with open(filepath, "rb") as f:
            image_data = f.read()
            image_base64 = base64.b64encode(image_data).decode("utf-8")
        
        # Determine image MIME type from file extension
        file_ext = original_filename.rsplit('.', 1)[1].lower()
        mime_type = f"image/{file_ext}" if file_ext != 'jpg' else "image/jpeg"
        print("file ready to send to OpenAI Vision API")
        
        # Process image and return JSON response
        try:
                # Define the tool schema for retrieve_document
                tools = [
                    {
                        "type": "function",
                        "function": {
                            "name": "retrieve_document",
                            "description": "Retrieve bullet journal entries from the database. Can retrieve by date, by page number, or by both. Use this to check if data already exists before processing the image.",
                            "parameters": {
                                "type": "object",
                                "properties": {
                                    "date": {
                                        "type": "string",
                                        "description": "The date in format DD-MM-YYYY (e.g., '26-11-2025'). Check the database for existing entries for this date.",
                                        "nullable": True
                                    },
                                    "page": {
                                        "type": "integer",
                                        "description": "The page number (e.g., 26). Can be used alone or together with date to retrieve entries for a specific page.",
                                        "nullable": True
                                    }
                                },
                                "required": []
                            }
                        }
                    }
                ]
                
                # First, detect dates in the image and check database
                # Step 1: Quick date detection
                detection_messages = [
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": "Quickly identify all dates in DD-MM-YYYY format visible in this image. Return only a JSON array of date strings, nothing else. Example: [\"26-11-2025\", \"27-11-2025\"]"},
                            {
                                "type": "image_url",
                                "image_url": {
                                    "url": f"data:{mime_type};base64,{image_base64}"
                                }
                            }
                        ]
                    }
                ]
                
                detected_dates = []
                try:
                    detection_response = client.chat.completions.create(
                        model="gpt-5.1-2025-11-13",
                        messages=detection_messages
                    )
                    dates_text = detection_response.choices[0].message.content.strip()
                    # Try to parse dates from response
                    if dates_text.startswith('[') and dates_text.endswith(']'):
                        detected_dates = json.loads(dates_text)
                    else:
                        # Fallback: extract dates from text
                        date_pattern = r'\d{2}-\d{2}-\d{4}'
                        detected_dates = re.findall(date_pattern, dates_text)
                except Exception as e:
                    print(f"Error detecting dates: {e}")
                    detected_dates = []
                
                # Step 2: Check database for existing data using tool calling
                existing_data_context = ""
                if detected_dates:
                    for date in detected_dates:
                        try:
                            existing_doc = retrieve_document(date=date)
                            if existing_doc:
                                # Format existing data for context
                                existing_items = existing_doc.get("items", [])
                                if existing_items:
                                    existing_data_context += f"\n\nEXISTING DATA FOR DATE {date}:\n"
                                    existing_data_context += json.dumps({
                                        "date": date,
                                        "day": existing_doc.get("day"),
                                        "items": existing_items
                                    }, default=str, indent=2)
                                    existing_data_context += "\n\nIMPORTANT: Merge new items from the image with these existing items. Avoid duplicates based on content similarity. Only add items that don't already exist."
                        except Exception as e:
                            print(f"Error retrieving document for date {date}: {e}")
                
                # Step 3: Send to OpenAI Vision API with streaming and tool calling
                initial_messages = [
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": f"You are a vision model that analyzes images of handwritten Bullet Journal (BuJo) pages and converts them into structured digital data.{existing_data_context}\n\nBefore processing, you can use the retrieve_document tool to check for existing data in the database for any dates you detect in the image."},
                            {
                                "type": "image_url",
                                "image_url": {
                                    "url": f"data:{mime_type};base64,{image_base64}"
                                }
                            }
                        ]
                    },
                    {
                        "role": "system",
                        "content": """You are a vision model that extracts structured digital data from handwritten Bullet Journal pages. Only return JSON, no explanation or markdown.
 
Before generating output, for every detected date or continuation reference, call retrieve_document(<DD-MM-YYYY>) or retrieve_document(none(date),<pageNumber>) when date is missing. Merge new items into existing data without duplicates. Do not remove items, update status only.
 
CONTINUATION RULE:

If no full date exists and header is "<A>/<B>" (ex: "3/7"):

A=source page,B=current page. Call retrieve_document(none(date),A). Use the returned date as the effective date for page B and for <DETECTED_DATE>.
 
CLASSIFICATION PRIORITY (evaluate in order):

1) Strikethrough (highest priority):

If text or bullet is crossed/scribbled by a line through content region (not an X symbol), set:

symbol="Deleted",taskType="Deleted",status="Deleted". Preserve content if possible; if OCR unreadable, reuse old content via retrieve_document. Overrides all other symbols.

An X bullet is NOT a strikethrough.
 
2) Overwritten symbols (no strike):

•→X => To Do Completed

•→/ => In Progress

O→/ => In Progress
 
3) Normal symbols (no strike, no overwrite):

• => taskType="To Do",status="Pending"

X => taskType="To Do",status="To Do Completed"

O => taskType="Event",status="Pending"

⬤ => taskType="Event",status="Event Completed"

/ => taskType="In Progress",status="In Progress"

= => taskType="Emotion",status="Pending"

(no symbol)=> Note,status="Pending" unless struck
 
TIME RULE:

All items require time. If missing, inherit previous time on same date; if none, "00:00". Subcontent inherits parent time. Normalize to "HH:MM".
 
DAY RULE:

If day exists use it; if only date exists compute weekday and fill Mon,Tue,Wed,Thu,Fri,Sat,Sun.
 
PAGE NUMBER:

Extract page integer if visible. In "A/B" pattern, B=page.
 
HABIT (one value per date):

Work Occupied|Focused|Balanced|Self Care based on majority activity type.
 
EMOTION (one value per date):

Joy|Calm|Focus|Stress|Sadness. Infer from "=" lines, emotional words, or overall tone.
 
SUBCONTENT:

Indented or "-" under previous item => subcontent array. Otherwise empty array.
 
MERGE RULES:

If no existing record: build new, Deleted only if visibly struck now.

If existing record:

- Try to match by time+content similarity or time+order for unreadable strike.

- If matched: update existing item fields instead of appending. If struck now: set Deleted.

- If no match: append.

- For unmatched existing items: if not already Deleted, set status="Deleted".

- Never duplicate, never remove.
 
OUTPUT JSON FORMAT (must follow exactly):

{

"<DETECTED_DATE>":[

{

"date":"<DD-MM-YYYY>",

"day":"<3-letter>",

"Page":<int or null>,

"items":[

{"time":"HH:MM","symbol":"•"|"X"|"O"|"⬤"|"/"|"="|"Deleted"|null,"taskType":"To Do"|"Event"|"In Progress"|"Emotion"|"Deleted"|"Note","content":"<text or null>","subcontent":["..."],"status":"Pending"|"To Do Completed"|"Event Completed"|"In Progress"|"Deleted"}

],

"Habit":"Work Occupied"|"Focused"|"Balanced"|"Self Care",

"Emotion":"Joy"|"Calm"|"Focus"|"Stress"|"Sadness"

}

]

}
 
Multiple dates => multiple top keys.
 
GENERAL:

Do not fabricate content or dates. Preserve text. If unreadable and not strikethrough recovery, set content:null. Output valid JSON only.

 """
                    }
                ]
                
                # Check database for existing data using detected dates
                # This happens before streaming to provide context
                if detected_dates:
                    for date in detected_dates:
                        try:
                            existing_doc = retrieve_document(date=date)
                            if existing_doc:
                                existing_items = existing_doc.get("items", [])
                                if existing_items:
                                    existing_data_context += f"\n\nEXISTING DATA FOR DATE {date}:\n"
                                    existing_data_context += json.dumps({
                                        "date": date,
                                        "day": existing_doc.get("day"),
                                        "items": existing_items
                                    }, default=str, indent=2)
                                    existing_data_context += "\n\nIMPORTANT: Merge new items from the image with these existing items. Avoid duplicates based on content similarity. Only add items that don't already exist."
                        except Exception as e:
                            print(f"Error retrieving document for date {date}: {e}")
                
                # Update the user message with existing data context
                initial_messages[0]["content"][0]["text"] = f"You are a vision model that analyzes images of handwritten Bullet Journal (BuJo) pages and converts them into structured digital data.{existing_data_context}\n\nYou can also use the retrieve_document tool to check for any additional dates you detect in the image."
                
                # Make a non-streaming call with tool calling to let model check database if needed
                messages = initial_messages.copy()
                max_tool_iterations = 3  # Limit tool call iterations
                iteration = 0
                
                while iteration < max_tool_iterations:
                    response = client.chat.completions.create(
                        model="gpt-5.1-2025-11-13",
                        messages=messages,
                        tools=tools,
                        tool_choice="auto"
                    )
                    
                    response_message = response.choices[0].message
                    
                    # If no tool calls, break and proceed to final response
                    if not response_message.tool_calls:
                        break
                    
                    # Add assistant message with tool calls
                    messages.append({
                        "role": "assistant",
                        "content": response_message.content,
                        "tool_calls": [
                            {
                                "id": tool_call.id,
                                "type": "function",
                                "function": {
                                    "name": tool_call.function.name,
                                    "arguments": tool_call.function.arguments
                                }
                            }
                            for tool_call in response_message.tool_calls
                        ]
                    })
                    
                    # Execute tool calls
                    for tool_call in response_message.tool_calls:
                        if tool_call.function.name == "retrieve_document":
                            function_args = json.loads(tool_call.function.arguments)
                            date = function_args.get("date")
                            page = function_args.get("page")
                            
                            try:
                                function_response = retrieve_document(date=date, page=page)
                                if function_response is None:
                                    function_content = json.dumps({"message": f"No entries found for date: {date}"})
                                else:
                                    function_content = json.dumps(function_response, default=str)
                            except Exception as e:
                                function_content = json.dumps({"error": str(e)})
                            
                            # Add tool response
                            messages.append({
                                "role": "tool",
                                "tool_call_id": tool_call.id,
                                "name": tool_call.function.name,
                                "content": function_content
                            })
                    
                    iteration += 1
                
                # Get final response (non-streaming)
                response = client.chat.completions.create(
                    model="gpt-5.1-2025-11-13",
                    messages=messages
                )
                
                full_content = response.choices[0].message.content
                
                # Return JSON response without storing
                return jsonify({
                    "content": full_content,
                    "file_path": filepath,
                    "filename": filename
                })
                
        except Exception as e:
            return jsonify({"error": str(e)}), 500
        
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/hackathon/store_documents', methods=['POST'])
def store_documents():
    """Endpoint to parse and store bullet journal documents in MongoDB"""
    try:
        data = request.json
        if not data or 'content' not in data:
            return jsonify({"error": "Content is required"}), 400
        
        full_content = data.get('content')
        
        # Parse and store the JSON content in MongoDB
        try:
            # Parse the full_content JSON
            parsed_data = json.loads(full_content)
            
            # New structure: { "date": [{ date, day, Page, items[], Habit, Emotion }] }
            stored_docs = []
            for date_key, entries_list in parsed_data.items():
                if entries_list and len(entries_list) > 0:
                    # Process each entry in the array
                    for entry in entries_list:
                        # Extract fields from the entry
                        entry_date = entry.get("date") or date_key
                        day = entry.get("day")
                        page = entry.get("Page")
                        items = entry.get("items", [])
                        habit = entry.get("Habit")
                        emotion = entry.get("Emotion")
                        
                        # Transform items to ensure consistent format
                        transformed_items = []
                        for item in items:
                            transformed_item = {
                                "time": item.get("time"),
                                "symbol": item.get("symbol"),
                                "taskType": item.get("taskType"),
                                "content": item.get("content"),
                                "subcontent": item.get("subcontent", []),
                                "status": item.get("status")
                            }
                            transformed_items.append(transformed_item)
                        
                        # Create document for this date entry
                        document = {
                            "date": entry_date,
                            "day": day,
                            "Page": page,
                            "items": transformed_items,
                            "Habit": habit,
                            "Emotion": emotion
                        }
                        
                        # Store in MongoDB
                        result = store_document(document)
                        stored_docs.append({
                            "date": entry_date,
                            "storage_result": result
                        })
            
            # Return JSON response
            return jsonify({
                "stored_documents": stored_docs,
                "message": "Documents stored successfully"
            }), 200
        except json.JSONDecodeError as e:
            print(f"Error parsing JSON: {e}")
            print(f"Full content: {full_content[:500]}")  # Print first 500 chars for debugging
            return jsonify({
                "error": "Failed to parse JSON response",
                "storage_error": "Failed to parse JSON response"
            }), 500
        except Exception as e:
            print(f"Error storing documents: {e}")
            return jsonify({
                "error": str(e),
                "storage_error": str(e)
            }), 500
            
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/hackathon/chat', methods=['POST'])
def chat():
    data = request.json
    message = data.get('message', '')
    conversation_history = data.get('history', [])
    
    if not message:
        return jsonify({"error": "Message is required"}), 400
    
    try:
        # Define the tool schema for retrieve_document (using new tools API)
        tools = [
            {
                "type": "function",
                "function": {
                    "name": "retrieve_document",
                    "description": "Retrieve bullet journal entries from the database. Can retrieve by date, by page number, by both, or all entries if neither is provided.",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "date": {
                                "type": "string",
                                "description": "The date in format DD-MM-YYYY or DD-MM-YY (e.g., '02-11-25' or '26-11-2025'). If not provided, returns all documents.",
                                "nullable": True
                            },
                            "page": {
                                "type": "integer",
                                "description": "The page number (e.g., 26). Can be used alone or together with date to retrieve entries for a specific page.",
                                "nullable": True
                            }
                        },
                        "required": []
                    }
                }
            }
        ]
        
        # Prepare messages for OpenAI
        messages = []

        # Add system prompt for natural conversation
        messages.append({
            "role": "system",
            "content": """You are a friendly, conversational assistant that helps users understand and manage their bullet journal data.

When users ask questions about their bullet journal entries, respond in natural, conversational language like a helpful friend or coach. Don't just list raw data - explain things clearly and provide insights.

Key guidelines:
- Be conversational and friendly, not robotic
- Summarize information in an easy-to-understand way
- Provide context and insights about their habits, productivity, and well-being
- Use the retrieve_document tool when you need to look up specific data
- When showing data, format it nicely with natural language explanations
- If they ask about trends or patterns, analyze the data and provide meaningful insights
- Be encouraging and supportive about their journaling habits

Remember: You're not just returning data - you're having a conversation about their life, habits, and goals."""
        })

        # Add conversation history
        for msg in conversation_history:
            # Handle tool call messages (new format)
            if msg.get("role") == "assistant" and msg.get("tool_calls"):
                messages.append({
                    "role": "assistant",
                    "content": msg.get("content"),  # Can be None for assistant with tool_calls
                    "tool_calls": msg.get("tool_calls")
                })
            elif msg.get("role") == "tool":
                messages.append({
                    "role": "tool",
                    "tool_call_id": msg.get("tool_call_id"),
                    "name": msg.get("name"),
                    "content": msg.get("content") or ""  # Ensure content is never null for tool messages
                })
            else:
                messages.append({
                    "role": msg.get("role", "user"),
                    "content": msg.get("content", "")
                })
        
        # Add current message
        messages.append({
            "role": "user",
            "content": message
        })
        
        # Get response from OpenAI with tool calling
        response = client.chat.completions.create(
            model="gpt-5-nano-2025-08-07",
            messages=messages,
            tools=tools,
            tool_choice="auto"  # Let the model decide when to call the tool
        )
        
        response_message = response.choices[0].message
        
        # Check if the model wants to call a tool
        if response_message.tool_calls:
            # Handle multiple tool calls (though we only have one)
            for tool_call in response_message.tool_calls:
                function_name = tool_call.function.name
                tool_call_id = tool_call.id
                
                if function_name == "retrieve_document":
                    # Parse function arguments
                    function_args = json.loads(tool_call.function.arguments)
                    date = function_args.get("date")
                    page = function_args.get("page")
                    
                    # Call the actual function
                    try:
                        function_response = retrieve_document(date=date, page=page)
                        
                        # Handle None response
                        if function_response is None:
                            function_result = {"message": f"No entries found for date: {date}" if date else "No entries found in database"}
                        elif isinstance(function_response, list) and len(function_response) == 0:
                            function_result = {"message": "No entries found in database"}
                        else:
                            function_result = function_response
                        
                        # Serialize to JSON string
                        function_content = json.dumps(function_result, default=str)
                        
                    except Exception as e:
                        function_content = json.dumps({"error": str(e)})
                    
                    # Add tool call and response to messages
                    messages.append({
                        "role": "assistant",
                        "content": response_message.content,
                        "tool_calls": [
                            {
                                "id": tool_call_id,
                                "type": "function",
                                "function": {
                                    "name": function_name,
                                    "arguments": tool_call.function.arguments
                                }
                            }
                        ]
                    })
                    messages.append({
                        "role": "tool",
                        "tool_call_id": tool_call_id,
                        "name": function_name,
                        "content": function_content
                    })
                    
                    # Get final response from OpenAI with tool result
                    second_response = client.chat.completions.create(
                        model="gpt-5-nano-2025-08-07",
                        messages=messages,
                        tools=tools
                    )
                    
                    result = second_response.choices[0].message.content
                else:
                    result = f"Unknown tool called: {function_name}"
        else:
            # No tool call, return the regular response
            result = response_message.content
        
        return jsonify({
            "message": result,
            "role": "assistant"
        }), 200
        
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/hackathon/table', methods=['POST'])
def table():
    data = request.json
    date = data.get('date')
    page = data.get('page')

    table = retrieve_document(date=date, page=page)
    return jsonify({
        "table": table
    }), 200

@app.route('/hackathon/analytics', methods=['GET'])
def analytics():
    import re
    try:
        # Get all documents from the collection
        all_documents = retrieve_document(date=None)
        
        if not all_documents:
            return jsonify({
                "total_task": 0,
                "pending_task": 0,
                "completed_task": 0,
                "in_progress_task": 0,
                "sentiment_analysis": {
                    "joy": 0,
                    "calm": 0,
                    "sadness": 0,
                    "stress": 0,
                    "focus": 0
                },
                "heatmap": []
            }), 200
        
        # Initialize counters
        total_task = 0
        pending_task = 0
        completed_task = 0
        in_progress_task = 0
        sentiment_counts = {
            "joy": 0,
            "calm": 0,
            "sadness": 0,
            "stress": 0,
            "focus": 0
        }
        heatmap_data = []
        
        # Emotion to emoji mapping
        emotion_emoji_map = {
            "joy": "😃",
            "calm": "😌",
            "sadness": "😢",
            "stress": "😫",
            "focus": "🧐",
            "happy": "😊",
            "sad": "😢",
            "anxious": "😰",
            "excited": "🤩",
            "relaxed": "😌",
            "tired": "😴",
            "energetic": "⚡"
        }
        
        # Habit to emoji mapping
        habit_emoji_map = {
            "review": "📖",
            "movement": "🏋️",
            "work": "💼",
            "occupied": "📋",
            "exercise": "🏃",
            "reading": "📚",
            "meditation": "🧘",
            "sleep": "💤",
            "study": "📝",
            "social": "👥",
            "creative": "🎨",
            "rest": "😴"
        }
        
        # Process each document
        for doc in all_documents:
            items = doc.get("items", [])
            emotion = doc.get("Emotion", "").lower() if doc.get("Emotion") else ""
            habit = doc.get("Habit", "").lower() if doc.get("Habit") else ""
            date = doc.get("date", "")
            
            # Count total tasks (To Do + Event)
            for item in items:
                task_type = item.get("taskType", "").lower()
                if task_type in ["to do", "todo", "task", "event"]:
                    total_task += 1
                    
                    # Count tasks by status (case-insensitive)
                    # Check status - handle "Event Completed", "To Do Completed", "Pending", "In Progress"
                    status = item.get("status", "")
                    if not status:
                        continue
                    status_lower = status.lower()
                    
                    # Check for completed first (matches "Event Completed", "To Do Completed")
                    if "completed" in status_lower:
                        completed_task += 1
                    # Check for pending
                    elif "pending" in status_lower:
                        pending_task += 1
                    # Check for in progress (matches "In Progress" with space)
                    elif "in progress" in status_lower or "in_progress" in status_lower:
                        in_progress_task += 1
            
            # Sentiment analysis based on Emotion (case-insensitive regex)
            if emotion:
                if re.search(r'\bjoy\b|\bhappy\b|\bexcited\b', emotion, re.IGNORECASE):
                    sentiment_counts["joy"] += 1
                elif re.search(r'\bcalm\b|\brelaxed\b|\bpeaceful\b', emotion, re.IGNORECASE):
                    sentiment_counts["calm"] += 1
                elif re.search(r'\bsadness\b|\bsad\b|\bdown\b', emotion, re.IGNORECASE):
                    sentiment_counts["sadness"] += 1
                elif re.search(r'\bstress\b|\banxious\b|\bworried\b|\btension\b', emotion, re.IGNORECASE):
                    sentiment_counts["stress"] += 1
                elif re.search(r'\bfocus\b|\bconcentrated\b|\battentive\b', emotion, re.IGNORECASE):
                    sentiment_counts["focus"] += 1
            
            # Heatmap: Get emoji based on Emotion or Habit
            emoji = None
            if emotion:
                for key, emoji_val in emotion_emoji_map.items():
                    if key in emotion:
                        emoji = emoji_val
                        break
            
            if not emoji and habit:
                for key, emoji_val in habit_emoji_map.items():
                    if key in habit:
                        emoji = emoji_val
                        break
            
            # Default emoji if nothing matches
            if not emoji:
                emoji = "📅"
            
            # Add to heatmap (you might want to parse the date to get day of month)
            heatmap_data.append({
                "date": date,
                "emotion": doc.get("Emotion", ""),
                "habit": doc.get("Habit", ""),
                "emoji": emoji
            })
        
        return jsonify({
            "total_task": total_task,
            "pending_task": pending_task,
            "completed_task": completed_task,
            "in_progress_task": in_progress_task,
            "sentiment_analysis": sentiment_counts,
            "heatmap": heatmap_data
        }), 200
        
    except Exception as e:
        print(f"Error in analytics endpoint: {e}")
        return jsonify({
                "error": str(e),
                "total_task": 0,
                "pending_task": 0,
                "completed_task": 0,
                "in_progress_task": 0,
                "sentiment_analysis": {
                    "joy": 0,
                    "calm": 0,
                    "sadness": 0,
                    "stress": 0,
                    "focus": 0
                },
                "heatmap": []
            }), 500


if __name__ == '__main__':
    app.run(debug=True)
