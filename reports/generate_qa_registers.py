"""Generate the requested DOCX/XLSX evidence artifacts using only Python stdlib."""

from pathlib import Path
from xml.sax.saxutils import escape
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "reports"


def wtag(tag, text):
    return f'<w:{tag}>{escape(str(text))}</w:{tag}>'


def paragraph(text, style=None):
    ppr = f'<w:pPr><w:pStyle w:val="{style}"/></w:pPr>' if style else ""
    return f'<w:p>{ppr}<w:r><w:t xml:space="preserve">{escape(text)}</w:t></w:r></w:p>'


def make_docx():
    summary = (OUT / "DocCare_Test_Execution_Summary.md").read_text(encoding="utf-8")
    checklist = (OUT / "DocCare_Manual_Test_Checklist.md").read_text(encoding="utf-8")
    paras = [paragraph("DocCare", "Title"), paragraph("Complete Software Testing and Quality Assurance Report", "Subtitle"),
             paragraph("Evidence-based execution report • 14 December 2026 • DocCare Hospital Management System")]
    paras.append(paragraph("Executive assessment", "Heading1"))
    paras.append(paragraph("The frontend production build and OpenAPI structure validation passed. Fourteen automated Node tests passed. Ninety-four runner failures were classified as blocked because Atlas SRV DNS timed out during database suite setup; no dependent assertions reached the application database. No functional defect was confirmed. Production readiness is blocked pending isolated database integration execution and critical journey verification."))
    paras.append(paragraph("Project overview and architecture", "Heading1"))
    paras.append(paragraph("DocCare is a React 19 and Vite frontend using Axios, backed by Express 5 and Mongoose/MongoDB Atlas. The API uses JWT-backed sessions, bcrypt password hashing, role authorization, MSG91 OTP flows, and Swagger/OpenAPI 3.0.3. Vite proxies /api to the backend; Axios uses /api as its base URL. The Express application applies Helmet, CORS, cookie parsing, JSON/form body limits, health checks and centralized routing."))
    paras.append(paragraph("Objectives, scope and strategy", "Heading1"))
    paras.append(paragraph("Testing was performed first, with no functional changes. Scope included package/runtime inspection, existing automated suite execution, frontend build, lint, OpenAPI validation, disconnected-DB HTTP behavior and mocked MSG91 response mapping. Integration tests are designed to use NODE_ENV=test and the doccare_test database name. Browser journeys, live Atlas behavior, live MSG91, and runtime performance remain out of scope for this execution because required external connectivity/tooling was unavailable."))
    paras.append(paragraph("Environment and tools", "Heading1"))
    paras.append(paragraph("Node v24.13.1; npm 11.8.0; backend engine requirement >=20.19.0. Existing tools: Node built-in test runner, Oxlint, Vite build, Swagger/OpenAPI validator. No frontend component test library, Playwright, Puppeteer, python-docx, or spreadsheet library was installed. Reports were generated with Python standard library only. No .env contents or credentials were inspected or included."))
    paras.append(paragraph("Test execution summary", "Heading1"))
    for line in ["Total runner results: 108; passed: 14; blocked: 94; skipped/cancelled: 0.",
                 "Unit: 2 passed (mocked MSG91 service responses). Integration: 92 named cases blocked and 2 suite lifecycle failures from the same DB connection timeout.",
                 "API: 12 disconnected-server behavior checks passed; DB-backed API scenarios blocked.",
                 "Frontend component: not tested. End-to-end: not tested. Security dynamic scans: not tested.",
                 "Performance: Vite build took 1.75 seconds; service/database latency and load were not measured."]:
        paras.append(paragraph(line, "ListBullet"))
    paras.append(paragraph("Build, lint and API specification", "Heading1"))
    paras.append(paragraph("Vite 8.4.1 transformed 2,314 modules and emitted a 477.27 kB JavaScript bundle (141.29 kB gzip) plus 49.56 kB CSS (9.90 kB gzip). Build passed in 1.75 s. OpenAPI validation passed: version 3.0.3, 70 paths, 22 tags and 16 schemas. Lint exited 0 with five warnings: three unused bindings/parameters, one synchronous state update in an effect and one missing hook dependency."))
    paras.append(paragraph("Backend, API and database results", "Heading1"))
    paras.append(paragraph("Twelve server tests passed: health accurately returned 503 while MongoDB was disconnected; public root/API information remained available; signout cleared cookies; CORS allow/deny/preflight behaved as expected; protected API requests failed closed; unknown paths returned JSON 404; malformed JSON was handled centrally; and Mongo connection diagnostics did not expose URI credentials. The database was not reached, so CRUD, unique/index/TTL behavior, relationships, query plans, transaction consistency and reconnection with a live DB are unverified."))
    paras.append(paragraph("Authentication, OTP and authorization", "Heading1"))
    paras.append(paragraph("Two MSG91 service tests passed using mocked provider HTTP responses. This does not verify live MSG91. Existing database-dependent tests cover patient/staff signup challenges, OTP replay/attempt/cooldown/expiry, sessions, password errors, approval states, role access, ownership, and admin revocation, but all were blocked before assertions by the Atlas DNS failure. Authentication and OTP end-to-end status therefore remains blocked or limited to isolated units."))
    paras.append(paragraph("Module coverage", "Heading1"))
    for line in ["Doctor: profile, directory filters, availability, appointment ownership tests exist; execution blocked.",
                 "Receptionist: approval, login, dashboard and patient lookup scenarios exist; execution blocked.",
                 "Patient: signup/login/profile/ownership/appointments/clinical record scenarios exist; execution blocked.",
                 "Admin: auth, approval/suspension/account management scenarios exist; execution blocked.",
                 "Appointments: availability, booking and duplicate booking tests exist; concurrency and timezone behavior not verified.",
                 "Medical records and prescriptions: ownership, role restriction and validation tests exist; execution blocked.",
                 "Frontend: production compilation passed; component behavior, browser console, responsive layout, missing assets and UI/API journeys not tested."]:
        paras.append(paragraph(line, "ListBullet"))
    paras.append(paragraph("Security and performance", "Heading1"))
    paras.append(paragraph("Observed server security checks passed for CORS behavior, disconnected fail-closed handling, malformed input handling and diagnostic redaction. Auth/RBAC/IDOR integration cases could not run. No browser security scan, XSS rendering test, CSRF assessment, live cookie/TLS verification or uncontrolled load test was performed. Performance evidence is limited to build time and bundle output; no runtime latency, database query, memory, or recovery metrics were collected."))
    paras.append(paragraph("Defect and issue register", "Heading1"))
    for line in ["QA-001 (Environment blocker, high priority): Atlas SRV query timed out before database tests; remedy DNS/network access to the dedicated test DB and rerun.",
                 "QA-002 (Coverage gap, medium): no frontend component or E2E framework installed; primary UI journeys remain unverified.",
                 "QA-003 (Coverage gap, medium): runtime APIs and latency were not measured in a connected staging environment.",
                 "QA-004 (Lint debt, low): five warnings remain. No functional defects confirmed; no application changes made during this QA pass."]:
        paras.append(paragraph(line, "ListBullet"))
    paras.append(paragraph("Final quality gate", "Heading1"))
    for line in ["BUILD PASS; BACKEND PASS WITH LIMITATIONS; DATABASE BLOCKED; FRONTEND PASS WITH LIMITATIONS; API PASS WITH LIMITATIONS.",
                 "AUTHENTICATION BLOCKED; OTP PASS WITH LIMITATIONS; ADMIN, DOCTOR, RECEPTIONIST, PATIENT, APPOINTMENT and CLINICAL WORKFLOW BLOCKED.",
                 "SECURITY and PERFORMANCE PASS WITH LIMITATIONS; AUTOMATED TEST PASS WITH LIMITATIONS; PRODUCTION READINESS BLOCKED."]:
        paras.append(paragraph(line))
    paras.append(paragraph("Evidence and appendix", "Heading1"))
    for line in ["Commands: backend npm.cmd test; root npm.cmd run build; root npm.cmd run lint; backend node scripts/validateSpec.js.",
                 "Database-independent rerun: node --test tests/server.test.js tests/msg91Service.test.js — 14 passed, 0 failed.",
                 "Detailed API execution matrix, environment, evidence references and known limitations: see DocCare_Test_Execution_Summary.md.",
                 "Manual checklist is included below; all items are pending and were not executed."]:
        paras.append(paragraph(line))
    paras.append(paragraph("Manual checklist", "Heading1"))
    for line in checklist.splitlines():
        if line.startswith("# ") or line.startswith("**Status:") or not line.strip():
            continue
        if line.startswith("## "):
            paras.append(paragraph(line[3:], "Heading2"))
        else:
            paras.append(paragraph(line.replace("- [ ] ", "☐ ")))

    document = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
                '<w:body>' + "".join(paras) + '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/>'
                '<w:pgMar w:top="1440" w:right="1200" w:bottom="1440" w:left="1200"/></w:sectPr></w:body></w:document>')
    styles = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:sz w:val="20"/><w:rFonts w:ascii="Aptos" w:hAnsi="Aptos"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:color w:val="123B5D"/><w:sz w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:rPr><w:color w:val="31708E"/><w:sz w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:rPr><w:b/><w:color w:val="123B5D"/><w:sz w:val="30"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:color w:val="31708E"/><w:sz w:val="24"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="360"/></w:pPr></w:style></w:styles>'''
    rels = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'''
    package_rels = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'''
    content_types = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'''
    path = OUT / "DocCare_Complete_Software_Testing_Report.docx"
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", content_types)
        z.writestr("_rels/.rels", package_rels)
        z.writestr("word/document.xml", document)
        z.writestr("word/styles.xml", styles)
        z.writestr("word/_rels/document.xml.rels", rels)
    return path


def col_name(n):
    result = ""
    while n:
        n, rem = divmod(n - 1, 26)
        result = chr(65 + rem) + result
    return result


def sheet_xml(rows):
    out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>']
    for ri, row in enumerate(rows, 1):
        out.append(f'<row r="{ri}">')
        for ci, value in enumerate(row, 1):
            ref = f"{col_name(ci)}{ri}"
            if isinstance(value, (int, float)):
                out.append(f'<c r="{ref}" t="n"><v>{value}</v></c>')
            else:
                out.append(f'<c r="{ref}" t="inlineStr"><is><t xml:space="preserve">{escape(str(value))}</t></is></c>')
        out.append("</row>")
    out.append("</sheetData><autoFilter ref=" + '"A1:' + col_name(max(map(len, rows))) + str(len(rows)) + '"/></worksheet>')
    return "".join(out)


def make_xlsx():
    cases = [["Case ID", "Category", "Module", "Scenario", "Expected", "Actual", "Result", "Evidence"]]
    test_files = sorted((ROOT / "backend" / "tests").glob("*.test.js"))
    idx = 1
    for file in test_files:
        name = file.name
        source = file.read_text(encoding="utf-8")
        titles = re.findall(r"\btest\(\s*['\"]([^'\"]+)['\"]", source)
        category = "Unit" if name == "msg91Service.test.js" else "API/Security" if name == "server.test.js" else "Integration"
        result = "PASS" if category in ("Unit", "API/Security") else "BLOCKED"
        evidence = "Node built-in test runner" if result == "PASS" else "Atlas SRV querySrv ETIMEOUT during test setup; assertion not reached"
        for title in titles:
            cases.append([f"TC-{idx:03d}", category, name.split(".")[0], title,
                          "Scenario-specific expected behavior", "Observed" if result == "PASS" else "Not executed", result, evidence])
            idx += 1
    cases.extend([
        [f"TC-{idx:03d}", "Integration setup", "clinicalRecords", "Test file lifecycle/setup", "DB connect and clean test-owned fixtures", "DB unavailable; fixture cleanup timed out", "BLOCKED", "Atlas SRV querySrv ETIMEOUT"],
        [f"TC-{idx + 1:03d}", "Integration setup", "staffOtp", "Test file lifecycle/setup", "DB connect and clean test-owned fixtures", "DB unavailable; fixture cleanup timed out", "BLOCKED", "Atlas SRV querySrv ETIMEOUT"],
    ])

    api = [
        ["Endpoint", "Method", "Role", "Scenario", "Expected", "Actual", "Result", "Evidence"],
        ["/api/health", "GET", "Public", "DB disconnected health", "503 disconnected", "503 disconnected", "PASS", "server.test.js"],
        ["/", "GET", "Public", "Root information", "200 HTML", "200 HTML", "PASS", "server.test.js"],
        ["/api", "GET", "Public", "API route index", "200 JSON", "200 JSON", "PASS", "server.test.js"],
        ["/api/auth/signout", "POST", "Any", "Stateless signout while DB down", "Cookie cleared", "Cookie cleared", "PASS", "server.test.js"],
        ["CORS preflight", "OPTIONS", "Browser", "Configured origin", "Allowed preflight", "Allowed", "PASS", "server.test.js"],
        ["CORS", "GET", "Browser", "Unconfigured origin", "No allow-origin", "No allow-origin", "PASS", "server.test.js"],
        ["/api/<protected>", "GET", "Unauthenticated", "Database down fail closed", "503", "503", "PASS", "server.test.js"],
        ["/unknown", "GET", "Public", "Unknown route", "404 JSON", "404 JSON", "PASS", "server.test.js"],
        ["API JSON body", "POST", "Public", "Malformed JSON", "Controlled error", "Controlled error", "PASS", "server.test.js"],
        ["/api/auth/signup and OTP", "POST", "Patient/Staff", "Registration lifecycle", "Validated challenge/OTP", "Not reached", "BLOCKED", "Atlas DNS setup failure"],
        ["/api/doctors and /api/appointments", "GET/POST", "Role-specific", "Directory, booking, ownership", "Route-specific", "Not reached", "BLOCKED", "Atlas DNS setup failure"],
        ["/api/medical-records and prescriptions", "GET/POST", "Doctor/Patient", "Clinical CRUD and ownership", "Route-specific", "Not reached", "BLOCKED", "Atlas DNS setup failure"],
        ["/api/admin/*", "GET/POST/PUT/PATCH", "Admin", "Admin auth and management", "Route-specific", "Not reached", "BLOCKED", "Atlas DNS setup failure"],
        ["OpenAPI document", "STATIC", "N/A", "Schema/route structure", "Valid OpenAPI", "3.0.3; 70 paths", "PASS", "validateSpec.js (static validation)"]]
    issues = [
        ["Issue ID", "Type", "Module", "Description", "Reproduction / evidence", "Severity", "Priority", "Root cause", "Affected files", "Fix", "Retest", "Remaining risk"],
        ["QA-001", "Environment blocker", "Database integration", "Atlas SRV lookup timed out before DB-dependent suites initialized", "npm test; querySrv ETIMEOUT", "High", "P1", "DNS/network to configured Atlas host unavailable in execution environment", "Test environment / DB connectivity", "None; external setup required", "Blocked; rerun needed", "All DB integration behavior unverified"],
        ["QA-002", "Coverage gap", "Frontend", "No component/browser automation framework installed", "Dependency inspection; no Playwright/Puppeteer/testing library", "Medium", "P2", "Frontend test tooling absent", "package configuration", "None; infrastructure proposal", "Not retested", "UI and full journeys unverified"],
        ["QA-003", "Coverage gap", "Runtime performance", "API/database response latency and browser startup not measured", "No connected runtime execution", "Medium", "P2", "External DB and browser unavailable", "N/A", "None", "Not retested", "Performance status limited"],
        ["QA-004", "Quality debt", "Lint", "Five warnings (3 unused bindings, 2 React hook warnings)", "npm run lint exits 0 with warnings", "Low", "P3", "Existing source/test lint warnings", "smokeApp.js, staffOtp test, clinicalRecords test, BookAppointment.jsx, Auth.jsx", "None; no functional defect confirmed", "Not retested", "Maintain warning debt"]]

    sheets = [("Test Cases", cases), ("API Matrix", api), ("Issue Register", issues)]
    names_xml = "".join(f'<sheet name="{escape(name)}" sheetId="{i}" r:id="rId{i}"/>' for i, (name, _) in enumerate(sheets, 1))
    workbook = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + names_xml + '</sheets></workbook>')
    rels = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + "".join(f'<Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i}.xml"/>' for i in range(1, 4)) + '</Relationships>'
    package_rels = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
    content_types = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' + "".join(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' for i in range(1, 4)) + '</Types>'
    path = OUT / "DocCare_Test_Case_Register.xlsx"
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", content_types)
        z.writestr("_rels/.rels", package_rels)
        z.writestr("xl/workbook.xml", workbook)
        z.writestr("xl/_rels/workbook.xml.rels", rels)
        for i, (_, rows) in enumerate(sheets, 1):
            z.writestr(f"xl/worksheets/sheet{i}.xml", sheet_xml(rows))
    # The defect register is a separate workbook containing the same issue sheet.
    defect_path = OUT / "DocCare_Defect_Register.xlsx"
    defect_workbook = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Defect Register" sheetId="1" r:id="rId1"/></sheets></workbook>')
    defect_rels = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'
    defect_types = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'
    with zipfile.ZipFile(defect_path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", defect_types)
        z.writestr("_rels/.rels", package_rels)
        z.writestr("xl/workbook.xml", defect_workbook)
        z.writestr("xl/_rels/workbook.xml.rels", defect_rels)
        z.writestr("xl/worksheets/sheet1.xml", sheet_xml(issues))
    return path, defect_path


if __name__ == "__main__":
    print(make_docx())
    for item in make_xlsx():
        print(item)
