from pymongo import MongoClient
from datetime import datetime
import os
from dotenv import load_dotenv

load_dotenv()

# MongoDB connection
MONGO_URI = os.getenv('MONGO_URI', 'mongodb+srv://Zedyes:Zedro@cluster0.49qqkck.mongodb.net/?appName=Cluster0')
DB_NAME = os.getenv('DB_NAME', 'hackathon')
COLLECTION_NAME = 'hackathon'

def get_mongo_client():
    """Get MongoDB client connection"""
    try:
        client = MongoClient(MONGO_URI)
        return client
    except Exception as e:
        print(f"Error connecting to MongoDB: {e}")
        raise

def store_document(document):
    """
    Store a document in MongoDB hackathon collection.
    Uses 'date' as the primary key for upsert operations.
    Updates existing document if date matches, inserts new if date doesn't exist.
    
    Document format: {
        "date": "26-11-2025",
        "day": "Wed",
        "items": [...]
    }
    """
    try:
        client = get_mongo_client()
        db = client[DB_NAME]
        collection = db[COLLECTION_NAME]
        
        # Validate that date exists
        date_value = document.get("date")
        if not date_value:
            raise ValueError("Document must contain a 'date' field")
        
        # Check if document with same date already exists
        existing = collection.find_one({"date": date_value})
        
        # Use upsert with $setOnInsert for created_at and $set for other fields
        # This ensures created_at is only set on insert, not on update
        update_operation = {
            "$set": {
                "date": date_value,
                "day": document.get("day"),
                "Page": document.get("Page"),
                "items": document.get("items", []),
                "Habit": document.get("Habit"),
                "Emotion": document.get("Emotion"),
                "updated_at": datetime.now()
            },
            "$setOnInsert": {
                "created_at": datetime.now()
            }
        }
        
        # Perform upsert operation - update if exists, insert if not
        result = collection.update_one(
            {"date": date_value},  # Primary key filter: date
            update_operation,
            upsert=True  # Insert if document doesn't exist
        )
        
        # Determine if it was an insert or update
        if result.upserted_id:
            # Document was inserted
            return {
                "status": "inserted",
                "date": date_value,
                "inserted_id": str(result.upserted_id)
            }
        else:
            # Document was updated
            return {
                "status": "updated",
                "date": date_value,
                "matched_count": result.matched_count,
                "modified_count": result.modified_count
            }
            
    except Exception as e:
        print(f"Error storing document: {e}")
        raise

def retrieve_document(date=None, page=None):
    """
    Retrieve document(s) from MongoDB hackathon collection.
    
    Args:
        date: Date string in format "DD-MM-YYYY" (e.g., "26-11-2025")
        page: Page number (integer, e.g., 26)
    
    Returns:
        - If both date and page provided: document matching both criteria
        - If only date provided: document for that date
        - If only page provided: document(s) for that page number
        - If neither provided: all documents
    """
    try:
        client = get_mongo_client()
        db = client[DB_NAME]
        collection = db[COLLECTION_NAME]
        
        # Build query based on provided parameters
        query = {}
        if date:
            query["date"] = date
        if page is not None:
            query["Page"] = page
        
        # If both date and page are provided, find_one returns single document
        # If only one is provided, find_one still works
        # If neither is provided, query is empty and we get all documents
        if date or page is not None:
            # Single document query
            document = collection.find_one(query)
            if document:
                # Remove MongoDB _id for JSON serialization
                document['_id'] = str(document['_id'])
            return document
        else:
            # Return all documents
            documents = list(collection.find())
            # Convert ObjectId to string for JSON serialization
            for doc in documents:
                doc['_id'] = str(doc['_id'])
            return documents
    except Exception as e:
        print(f"Error retrieving document: {e}")
        raise
