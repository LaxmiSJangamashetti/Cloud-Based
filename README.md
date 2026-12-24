# Cloud-Based-Personal-Data-Detector
# ☁️ Cloud-Based Personal Data Leak Detector

## 1. Project Overview

The **Cloud-Based Personal Data Leak Detector** is a cloud-based application developed to identify sensitive personal information present in documents. The system scans uploaded documents, detects personal information such as email addresses, phone numbers, Aadhaar numbers and other sensitive identifiers, and masks the detected information to reduce the risk of accidental data exposure.

The application uses **Streamlit** for its user interface and **Supabase** as its cloud database for storing scan history and related metadata.

The main objective of this project is to help users identify potential privacy risks before sharing documents.

---

## 2. Objectives

- To identify sensitive personal information in documents.
- To detect personal information using pattern-matching techniques.
- To mask detected sensitive information.
- To calculate and display document risk levels.
- To store scan history and metadata in a cloud database.
- To provide a dashboard with graphical representations of scan activity.
- To improve awareness of personal data privacy.

---

## 3. Technologies Used

| Technology | Purpose |
|---|---|
| Python | Main programming language |
| Streamlit | Web application and user interface |
| Supabase | Cloud database |
| PostgreSQL | Database management |
| Pandas | Data processing |
| Plotly | Graphical visualizations |
| Regular Expressions (Regex) | Sensitive information detection |
| PyPDF / PDF library | PDF document reading |
| Python-docx | DOCX document reading |

---

## 4. Key Features

### 4.1 User Authentication
- Username and password-based login.
- User registration and authentication.
- Access to the application after successful login.

### 4.2 Document Scanning
- Upload TXT, PDF and DOCX files.
- Scan documents for selected sensitive information.
- Identify detected personal data categories.

### 4.3 Personal Data Detection
The system uses pattern matching to identify information such as:
- Email addresses.
- Indian mobile phone numbers.
- Aadhaar-like number patterns.
- Credit/debit card-like number patterns.
- IP addresses.

### 4.4 Data Masking
Detected sensitive information is masked to reduce exposure. Users can view and download the masked document content.

### 4.5 Risk Assessment
The application displays risk levels based on detected findings:
- Low Risk
- Medium Risk
- High Risk

### 4.6 Cloud Storage
Supabase stores scan-related metadata, such as:
- User ID.
- Scan date.
- Total findings.
- Risk level.
- Detected data categories.

The original document content and actual detected personal values are not intended to be stored in the cloud database.

### 4.7 Dashboard and Cloud History
- Displays total scans.
- Shows the number of detected findings.
- Displays high-risk document statistics.
- Provides graphical representations of scan activity and risk distribution.
- Displays previous scan records.

---

## 5. System Architecture

The application follows this processing workflow:

```text
             USER
               |
               v
       STREAMLIT APPLICATION
               |
               v
        USER AUTHENTICATION
               |
               v
        DOCUMENT UPLOAD
          TXT / PDF / DOCX
               |
               v
        DOCUMENT READER
               |
               v
       PERSONAL DATA DETECTOR
          (REGEX PATTERNS)
               |
               v
         DATA MASKING
               |
               v
        RISK ASSESSMENT
               |
               v
       SUPABASE CLOUD DATABASE
        (SCAN METADATA)
               |
               v
        DASHBOARD AND HISTORY
```

---

## 6. Project Workflow

1. The user opens the application.
2. The user registers or logs in.
3. The user selects a document to upload.
4. The application extracts readable text from the document.
5. The detection engine searches for selected personal information patterns.
6. Detected information is masked.
7. The system calculates the total findings and risk level.
8. Scan metadata is saved in Supabase.
9. The user views the scan results and dashboard.
10. The user can download the masked report.

---

## 7. Software Requirements

- Python 3.10 or later.
- Visual Studio Code or another Python IDE.
- Supabase account.
- Internet connection.
- Modern web browser.

---

## 8. Installation and Setup

### Step 1: Download the Project

Download or clone the project repository and open the project folder in Visual Studio Code.

### Step 2: Create a Virtual Environment

Open the terminal in the project folder and execute:

```bash
python -m venv venv
```

### Step 3: Activate the Virtual Environment

For Windows PowerShell:

```powershell
.\venv\Scripts\Activate.ps1
```

### Step 4: Install Dependencies

```bash
pip install -r requirements.txt
```

### Step 5: Configure Supabase

1. Create a project in Supabase.
2. Open the project settings.
3. Navigate to API Keys.
4. Copy the project URL and a server-side secret key.
5. Create a `.env` file in the project root directory.

Add the following configuration:

```env
SUPABASE_URL=your_supabase_project_url
SUPABASE_SECRET_KEY=your_supabase_secret_key
```

Replace the example values with your actual Supabase credentials.

**Security Note:** Never upload the `.env` file or expose the Supabase secret key publicly. Use `.env.example` to share the required variable names without sharing credentials.

### Step 6: Configure the Database

Create the required database tables in Supabase:

- `app_users` – Stores username and password authentication information.
- `scan_reports` – Stores scan history and report metadata.

The database columns must match the application code and its SQL schema.

### Step 7: Run the Application

Execute:

```bash
python -m streamlit run app.py
```

The application will start locally.

Open the following address in your browser:

```text
http://localhost:8501
```

---

## 9. Expected Outcomes

The project provides the following outcomes:

- Detection of selected personal information patterns.
- Masking of detected sensitive information.
- Classification of documents into risk levels.
- Cloud-based storage of scan metadata.
- Dashboard with graphical scan statistics.
- Access to previous scan records.
- Downloadable masked reports.

---

## 10. Applications

The system can be useful in:

1. **Educational Institutions:** Identifying exposed student information in documents.
2. **Healthcare Organizations:** Helping identify personal identifiers in supported documents.
3. **Businesses:** Checking documents before sharing them.
4. **Government Offices:** Improving awareness of sensitive information in digital records.
5. **Individual Users:** Checking documents before uploading or sharing them online.

---

## 11. Limitations

- Detection depends on predefined patterns and may produce false positives or miss unusual formats.
- Scanned image PDFs are not supported unless OCR is added.
- The risk classification is based on application-defined logic and is not a certified security assessment.
- The application currently supports TXT, PDF and DOCX formats.
- The system identifies selected personal information patterns rather than detecting every possible data leak.

---

## 12. Future Enhancements

- Add Optical Character Recognition (OCR) for image-based documents.
- Support additional document formats.
- Improve detection accuracy using advanced techniques.
- Add more personal information detection patterns.
- Improve risk scoring and reporting.
- Add downloadable PDF reports.
- Enhance cloud analytics and monitoring.

---

## 13. Conclusion

The Cloud-Based Personal Data Leak Detector provides a simple approach to identifying and masking sensitive personal information in documents. By combining Python, Streamlit and Supabase, the project integrates document processing, personal data detection, risk assessment and cloud-based scan history.

The application helps users understand potential privacy risks and encourages safer document sharing practices.

---

## 14. Project Information

Project Title: Cloud-Based Personal Data Leak Detector

Project Domain: Cloud Computing

Frontend: Streamlit

Programming Language: Python

Cloud Database: Supabase

Project Type: Mini-Project

Developed For: Academic Project Submission
