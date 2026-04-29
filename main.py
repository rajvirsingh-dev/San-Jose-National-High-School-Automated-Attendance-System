import os
import uuid
import pickle
import time
import shutil
import calendar
from datetime import datetime, date
import sqlite3

import cv2
from fastapi import FastAPI, File, UploadFile, Form, Response
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
import face_recognition
import pandas as pd
from openpyxl import load_workbook
import starlette.responses

# --- DATABASE SETUP ---
def init_db():
    conn = sqlite3.connect('attendance.db')
    cursor = conn.cursor()
    # Student Profile Table
    cursor.execute('''CREATE TABLE IF NOT EXISTS students 
                      (id INTEGER PRIMARY KEY, name TEXT, lrn TEXT, gender TEXT)''')
    # Attendance Log Table (The simple version for now)
    cursor.execute('''CREATE TABLE IF NOT EXISTS logs 
                      (student_id TEXT, timestamp DATETIME, status TEXT)''')
    # Suspended Dates Table
    cursor.execute('''CREATE TABLE IF NOT EXISTS suspended_dates 
                      (date DATE PRIMARY KEY, reason TEXT)''')
    # Settings Table (for start/end of classes)
    cursor.execute('''CREATE TABLE IF NOT EXISTS settings 
                      (key TEXT PRIMARY KEY, value TEXT)''')
    conn.commit()
    conn.close()

# Initialize DB on startup
init_db()

# --- RECOGNITION LOGIC ---
def log_attendance(student_id, status="PRESENT"):
    conn = sqlite3.connect('attendance.db')
    cursor = conn.cursor()
    
    # Auto-sync: If user is recognized (pickle exists) but not in students DB (because of reset), add them back!
    cursor.execute("SELECT * FROM students WHERE name = ?", (student_id,))
    if cursor.fetchone() is None:
        cursor.execute("INSERT INTO students (name) VALUES (?)", (student_id,))
        
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    cursor.execute("INSERT INTO logs (student_id, timestamp, status) VALUES (?, ?, ?)", 
                   (student_id, now, status))
    conn.commit()
    conn.close()
    print(f"Logged ID {student_id} at {now} with status {status}")

# --- SF2 REPORTING LOGIC ---
def generate_sf2_report(month_name):
    conn = sqlite3.connect('attendance.db')
    # Pull all logs and students
    df = pd.read_sql_query("SELECT * FROM logs", conn)
    students_df = pd.read_sql_query("SELECT * FROM students", conn)
    suspended_df = pd.read_sql_query("SELECT * FROM suspended_dates", conn)
    settings_df = pd.read_sql_query("SELECT * FROM settings", conn)
    conn.close()
    
    # Extract settings
    settings = dict(zip(settings_df['key'], settings_df['value']))
    start_of_classes_str = settings.get('start_date', f"{datetime.now().year}-01-01")
    end_of_classes_str = settings.get('end_date', f"{datetime.now().year}-12-31")
    
    print(f"Processing SF2 for {month_name}...")
    output_filename = f"SF2_Generated.xlsx"
    template_path = 'sf2_template.xlsx'
    
    # Fallback if no template is provided yet
    if not os.path.exists(template_path):
        print("sf2_template.xlsx not found! Generating raw data dump instead.")
        df.to_excel(output_filename, index=False)
        return output_filename
        
    # Load your local template
    wb = load_workbook(template_path)
    ws = wb.active
    
    def set_cell_value(sheet, row, col, val):
        cell = sheet.cell(row=row, column=col)
        if type(cell).__name__ == 'MergedCell':
            for merged_range in sheet.merged_cells.ranges:
                if cell.coordinate in merged_range:
                    sheet.cell(row=merged_range.min_row, column=merged_range.min_col).value = val
                    break
        else:
            cell.value = val

    # --- SF2 CELL TARGETS ---
    # Fill Headers
    set_cell_value(ws, 6, 3, "301875") # School ID
    set_cell_value(ws, 6, 11, "2026-2027") # School Year
    set_cell_value(ws, 6, 24, month_name) # Report for the month of
    set_cell_value(ws, 8, 3, "San Jose National High School") # Name of School
    
    # Process Logs & Generate Calendar

    today = datetime.now().date()
    current_year = today.year
    
    try:
        start_of_classes_date = datetime.strptime(start_of_classes_str, "%Y-%m-%d").date()
    except:
        start_of_classes_date = date(current_year, 1, 1)
        
    try:
        end_of_classes_date = datetime.strptime(end_of_classes_str, "%Y-%m-%d").date()
    except:
        end_of_classes_date = date(current_year, 12, 31)
    
    suspended_dates = pd.to_datetime(suspended_df['date']).dt.date.tolist()
    try:
        month_num = datetime.strptime(month_name, '%B').month
    except ValueError:
        month_num = datetime.now().month
        
    num_days = calendar.monthrange(current_year, month_num)[1]
    
    day_abbrevs = {0: 'M', 1: 'T', 2: 'W', 3: 'TH', 4: 'F'}
    month_weekdays = []
    
    # We will lay out the days inside the month (M-F only)
    for day in range(1, num_days + 1):
        weekday_idx = calendar.weekday(current_year, month_num, day)
        if weekday_idx < 5: # Monday to Friday
            date_obj = datetime(current_year, month_num, day).date()
            month_weekdays.append({'date': date_obj, 'day_num': day, 'day_str': day_abbrevs[weekday_idx]})

    # Write the Dates and Days to Rows 11 and 12
    col_start_idx = 4 # Column D
    for i, day_info in enumerate(month_weekdays):
        if i >= 25: break # Standard SF2 max days limit
        cell_col = col_start_idx + i
        set_cell_value(ws, 11, cell_col, day_info['day_num'])
        set_cell_value(ws, 12, cell_col, day_info['day_str'])

    # Map Students and their Attendance
    start_row = 14 # Correct row according to template
    
    if not df.empty:
        df['date'] = pd.to_datetime(df['timestamp']).dt.date
    
    for index, student in students_df.iterrows():
        current_row = start_row + index
        student_id = str(student['name']) 
        
        # Write Student Name in Column B (col 2)
        set_cell_value(ws, current_row, 2, student['name'])
        
        absent_count = 0
        for i, day_info in enumerate(month_weekdays):
            if i >= 25: break
            cell_col = col_start_idx + i
            current_date = day_info['date']
            
            if not df.empty:
                logs_for_day = df[(df['student_id'] == student_id) & (df['date'] == current_date)]
            else:
                logs_for_day = pd.DataFrame()
            
            # --- NESTED LOGIC BOUNDARIES ---
            if current_date > today:
                set_cell_value(ws, current_row, cell_col, "") # Future date
            elif current_date < start_of_classes_date:
                set_cell_value(ws, current_row, cell_col, "") # Before classes started
            elif current_date > end_of_classes_date:
                set_cell_value(ws, current_row, cell_col, "") # After classes ended (Vacation)
            elif current_date in suspended_dates:
                set_cell_value(ws, current_row, cell_col, "") # Class suspended
            elif not logs_for_day.empty:
                set_cell_value(ws, current_row, cell_col, "✓") # Present
            else:
                set_cell_value(ws, current_row, cell_col, "X") # Absent
                absent_count += 1
                
        # Total Absences (Column AC / 29)
        set_cell_value(ws, current_row, 29, absent_count)
        
    wb.save(output_filename)
    return output_filename

# --- FASTAPI SETUP ---
app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_PATH = './data/registered_faces'
if not os.path.exists(DB_PATH):
    os.makedirs(DB_PATH)

def recognize(img):
    embeddings_unknown = face_recognition.face_encodings(img)
    if len(embeddings_unknown) == 0:
        return 'no_persons_found', False
    else:
        embeddings_unknown = embeddings_unknown[0]

    match = False
    j = 0

    db_dir = sorted([f for f in os.listdir(DB_PATH) if f.endswith('.pickle')])
    
    while ((not match) and (j < len(db_dir))):
        path_ = os.path.join(DB_PATH, db_dir[j])
        with open(path_, 'rb') as file:
            embeddings = pickle.load(file)[0]
        
        match = face_recognition.compare_faces([embeddings], embeddings_unknown)[0]
        j += 1

    if match:
        return db_dir[j - 1][:-7], True # returns the name/id
    else:
        return 'unknown_person', False

@app.post("/login")
async def login(file: UploadFile = File(...)):
    file.filename = f"{uuid.uuid4()}.png"
    contents = await file.read()
    with open(file.filename, "wb") as f:
        f.write(contents)

    user_name, match_status = recognize(cv2.imread(file.filename))

    if match_status:
        # Assuming user_name is the student_id or name for now
        log_attendance(user_name, "IN")

    os.remove(file.filename)
    return {'user': user_name, 'match_status': match_status}

@app.post("/logout")
async def logout(file: UploadFile = File(...)):
    file.filename = f"{uuid.uuid4()}.png"
    contents = await file.read()
    with open(file.filename, "wb") as f:
        f.write(contents)

    user_name, match_status = recognize(cv2.imread(file.filename))

    if match_status:
        log_attendance(user_name, "OUT")

    os.remove(file.filename)
    return {'user': user_name, 'match_status': match_status}

@app.post("/register_new_user")
async def register_new_user(file: UploadFile = File(...), text=None):
    file.filename = f"{uuid.uuid4()}.png"
    contents = await file.read()
    with open(file.filename, "wb") as f:
        f.write(contents)

    shutil.copy(file.filename, os.path.join(DB_PATH, f'{text}.png'))
    embeddings = face_recognition.face_encodings(cv2.imread(file.filename))
    
    if len(embeddings) > 0:
        with open(os.path.join(DB_PATH, f'{text}.pickle'), 'wb') as file_:
            pickle.dump(embeddings, file_)
        
        # Also add to sqlite db
        conn = sqlite3.connect('attendance.db')
        cursor = conn.cursor()
        # Use try-except in case text is not an integer ID
        cursor.execute("INSERT INTO students (name) VALUES (?)", (text,))
        conn.commit()
        conn.close()

    os.remove(file.filename)
    return {'registration_status': 200}

@app.get("/get_attendance_logs")
async def get_attendance_logs():
    try:
        month_name = datetime.now().strftime("%B")
        filename = generate_sf2_report(month_name)
        abs_path = os.path.abspath(filename)
        print(f"[SF2] Generated at: {abs_path}")
        if not os.path.exists(abs_path):
            return Response(content="File not found after generation", status_code=500)
        return FileResponse(
            path=abs_path,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            filename="SF2_Attendance_Report.xlsx",
            headers={"Content-Disposition": "attachment; filename=SF2_Attendance_Report.xlsx"}
        )
    except Exception as e:
        import traceback
        traceback.print_exc()
        return Response(content=f"Error generating report: {str(e)}", status_code=500)

# --- SUSPENDED DATES ENDPOINTS ---
@app.get("/get_suspended_dates")
async def get_suspended_dates():
    conn = sqlite3.connect('attendance.db')
    cursor = conn.cursor()
    cursor.execute("SELECT date, reason FROM suspended_dates ORDER BY date DESC")
    rows = cursor.fetchall()
    conn.close()
    return [{"date": row[0], "reason": row[1]} for row in rows]

from pydantic import BaseModel
class SuspendRequest(BaseModel):
    date: str
    reason: str

@app.post("/suspend_date")
async def suspend_date(request: SuspendRequest):
    conn = sqlite3.connect('attendance.db')
    cursor = conn.cursor()
    cursor.execute("INSERT OR REPLACE INTO suspended_dates (date, reason) VALUES (?, ?)", 
                   (request.date, request.reason))
    conn.commit()
    conn.close()
    return {"status": "success"}

class UnsuspendRequest(BaseModel):
    date: str

@app.post("/unsuspend_date")
async def unsuspend_date(request: UnsuspendRequest):
    conn = sqlite3.connect('attendance.db')
    cursor = conn.cursor()
    cursor.execute("DELETE FROM suspended_dates WHERE date = ?", (request.date,))
    conn.commit()
    conn.close()
    return {"status": "success"}

# --- SETTINGS ENDPOINTS ---
@app.get("/get_settings")
async def get_settings():
    conn = sqlite3.connect('attendance.db')
    cursor = conn.cursor()
    cursor.execute("SELECT key, value FROM settings")
    rows = cursor.fetchall()
    conn.close()
    return {row[0]: row[1] for row in rows}

class UpdateSettingsRequest(BaseModel):
    start_date: str
    end_date: str

@app.post("/update_settings")
async def update_settings(request: UpdateSettingsRequest):
    conn = sqlite3.connect('attendance.db')
    cursor = conn.cursor()
    cursor.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('start_date', ?)", (request.start_date,))
    cursor.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('end_date', ?)", (request.end_date,))
    conn.commit()
    conn.close()
    return {"status": "success"}

@app.post("/reset_database")
async def reset_database():
    conn = sqlite3.connect('attendance.db')
    cursor = conn.cursor()
    # Delete all rows from logs and students tables
    cursor.execute("DELETE FROM logs")
    cursor.execute("DELETE FROM students")
    conn.commit()
    conn.close()
    return {"status": "success", "message": "Database reset. Raw files retained."}

