// Interface language: English, Tamil, Hindi. Covers navigation, the app
// frame, sign-in, account settings and the parent and student screens.
// Messages from the server stay in English.
import { usePrefs } from "./preferences";

export const LANGUAGES = [
  ["en", "English"],
  ["ta", "தமிழ் (Tamil)"],
  ["hi", "हिन्दी (Hindi)"],
];

const ta = {
  // Navigation
  "nav.Home": "முகப்பு", "nav.Students": "மாணவர்கள்", "nav.Attendance": "வருகை", "nav.Homework": "வீட்டுப்பாடம்",
  "nav.Progress": "முன்னேற்றம்", "nav.Fees & receipts": "கட்டணம் & ரசீதுகள்", "nav.Class insights": "வகுப்பு பார்வை",
  "nav.Timetable": "கால அட்டவணை", "nav.Calendar": "நாட்காட்டி", "nav.Announcements": "அறிவிப்புகள்", "nav.Leave requests": "விடுப்பு கோரிக்கைகள்",
  "nav.Admissions": "சேர்க்கை", "nav.Publish results": "முடிவுகளை வெளியிடு", "nav.Promote students": "மாணவர் வகுப்பேற்றம்",
  "nav.New Admission": "புதிய சேர்க்கை", "nav.Reports": "அறிக்கைகள்", "nav.Schools": "பள்ளிகள்", "nav.Import students": "மாணவர் இறக்குமதி",
  "nav.Library": "நூலகம்", "nav.Transport": "போக்குவரத்து", "nav.Certificates": "சான்றிதழ்கள்", "nav.Shared records": "பகிர்ந்த பதிவுகள்",
  "nav.Users": "பயனர்கள்", "nav.School settings": "பள்ளி அமைப்புகள்", "nav.Audit log": "தணிக்கைப் பதிவு", "nav.My account": "என் கணக்கு",
  "tab.Home": "முகப்பு", "tab.Students": "மாணவர்", "tab.Attendance": "வருகை", "tab.Homework": "பாடம்", "tab.Progress": "முன்னேற்றம்",
  "tab.Leave": "விடுப்பு", "tab.Account": "கணக்கு", "tab.Timetable": "அட்டவணை", "tab.Library": "நூலகம்", "tab.Admissions": "சேர்க்கை", "tab.Reports": "அறிக்கை",
  // Frame
  "Sign out": "வெளியேறு", "Search students by name or admission no.": "பெயர் அல்லது சேர்க்கை எண் மூலம் தேடுங்கள்", "Open menu": "பட்டியலைத் திற",
  "Notifications": "அறிவிப்புகள்", "Mark all read": "அனைத்தையும் படித்ததாக்கு", "No notifications yet": "இன்னும் அறிவிப்புகள் இல்லை",
  "Dismiss": "மூடு", "Loading…": "ஏற்றுகிறது…", "Retry": "மீண்டும் முயல்",
  // Sign in
  "Sign in": "உள்நுழை", "Username": "பயனர்பெயர்", "Password": "கடவுச்சொல்", "Signing in…": "உள்நுழைகிறது…",
  "Sign in to EduPro": "EduPro-வில் உள்நுழையுங்கள்", "School management for staff, parents and students.": "ஆசிரியர்கள், பெற்றோர் மற்றும் மாணவர்களுக்கான பள்ளி மேலாண்மை.",
  // Account
  "My account": "என் கணக்கு", "Appearance": "தோற்றம்", "Language": "மொழி", "Follow my phone": "என் கைபேசி அமைப்பைப் பின்பற்று", "Auto": "தானியங்கு", "Light": "ஒளி", "Dark": "இருள்",
  "Display": "காட்சி",
  // Parent and student homes
  "My children": "என் குழந்தைகள்", "Attendance, results and fees at a glance.": "வருகை, முடிவுகள், கட்டணம் — ஒரே பார்வையில்.",
  "Attendance": "வருகை", "Results": "முடிவுகள்", "Fees due": "செலுத்த வேண்டிய கட்டணம்", "Paid": "செலுத்தப்பட்டது",
  "View profile": "சுயவிவரம்", "Progress": "முன்னேற்றம்", "Fees & receipts": "கட்டணம் & ரசீதுகள்",
  "Hi, {name}": "வணக்கம், {name}", "My progress": "என் முன்னேற்றம்", "Report card": "மதிப்பெண் அட்டை", "Timetable": "கால அட்டவணை", "Library": "நூலகம்",
  "Homework due ({n})": "செய்ய வேண்டிய வீட்டுப்பாடம் ({n})", "{n} to hand in online.": "{n} இணையத்தில் சமர்ப்பிக்க வேண்டும்.", "Open homework": "வீட்டுப்பாடம் திற",
  "Nothing due": "எதுவும் நிலுவையில் இல்லை", "To do": "செய்ய வேண்டும்", "Handed in": "சமர்ப்பிக்கப்பட்டது", "Marked": "மதிப்பிடப்பட்டது", "Redo": "மீண்டும் செய்", "On paper": "தாளில்",
  // Progress
  "Results, attendance and homework this year.": "இந்த ஆண்டின் முடிவுகள், வருகை, வீட்டுப்பாடம்.",
  "Attendance this year": "இந்த ஆண்டு வருகை", "Homework handed in": "சமர்ப்பித்த வீட்டுப்பாடம்", "Exam results over time": "தேர்வு முடிவுகள் காலப்போக்கில்",
  "Attendance by month": "மாத வாரியான வருகை", "Homework": "வீட்டுப்பாடம்", "Subjects": "பாடங்கள்", "Full profile": "முழு சுயவிவரம்", "All homework": "அனைத்து வீட்டுப்பாடம்",
  "Missing": "சமர்ப்பிக்கவில்லை", "Late": "தாமதம்", "Passed": "தேர்ச்சி", "Needs re-test": "மறுதேர்வு தேவை",
  // Fees
  "Bills, payments and printable receipts for your children.": "உங்கள் குழந்தைகளின் கட்டணங்கள், செலுத்தியவை, அச்சிடக்கூடிய ரசீதுகள்.",
  "Billed": "விதிக்கப்பட்டது", "Due": "நிலுவை", "Bills": "கட்டணங்கள்", "Payments": "செலுத்தியவை", "Receipt": "ரசீது", "Nil": "இல்லை",
  // Getting started
  "Welcome back": "மீண்டும் வருக", "Student Management": "மாணவர் மேலாண்மை", "Sign in to continue to your school": "உங்கள் பள்ளியைத் தொடர உள்நுழையவும்", "Forgot your password? Ask your school office to reset it.": "கடவுச்சொல் மறந்துவிட்டதா? பள்ளி அலுவலகத்திடம் மீட்டமைக்கக் கேளுங்கள்.", "Your whole school in one place": "உங்கள் பள்ளி முழுவதும் ஒரே இடத்தில்", "Attendance, homework, results and fees for every role.": "வருகை, வீட்டுப்பாடம், முடிவுகள், கட்டணம் — அனைவருக்கும்.", "Theme": "தோற்றம்", "Dashboard look": "முகப்பு தோற்றம்", "Menu": "பட்டி", "Save menu": "பட்டியைச் சேமி", "Role": "பங்கு", "Everyone in a role": "ஒரு பங்கில் அனைவரும்", "One school": "ஒரு பள்ளி", "Getting started": "தொடங்குவது எப்படி", "Getting Started": "தொடங்குவது எப்படி", "Got it": "புரிந்தது", "View Guide": "வழிகாட்டி", "Hide Getting Started": "இதை மறை", "Show on home screen": "முகப்பில் காட்டு", "Done": "முடிந்தது",
  // Getting-started tips (parents and students)
  "Marks, attendance and homework": "மதிப்பெண், வருகை, வீட்டுப்பாடம்", "Bills and receipts": "கட்டணங்களும் ரசீதுகளும்", "Ask for leave": "விடுப்பு கேளுங்கள்", "Tamil, Hindi or dark mode": "தமிழ், இந்தி அல்லது இருள் தோற்றம்",
  "Hand in homework online": "வீட்டுப்பாடத்தை இணையத்தில் சமர்ப்பி", "Your marks and attendance": "உங்கள் மதிப்பெண்களும் வருகையும்", "Reserve a library book": "நூலை முன்பதிவு செய்", "Today's timetable": "இன்றைய கால அட்டவணை",
};

const hi = {
  "nav.Home": "होम", "nav.Students": "छात्र", "nav.Attendance": "उपस्थिति", "nav.Homework": "गृहकार्य",
  "nav.Progress": "प्रगति", "nav.Fees & receipts": "शुल्क और रसीदें", "nav.Class insights": "कक्षा विश्लेषण",
  "nav.Timetable": "समय-सारणी", "nav.Calendar": "कैलेंडर", "nav.Announcements": "घोषणाएँ", "nav.Leave requests": "छुट्टी के अनुरोध",
  "nav.Admissions": "प्रवेश", "nav.Publish results": "परिणाम प्रकाशित करें", "nav.Promote students": "छात्र पदोन्नति",
  "nav.New Admission": "नया प्रवेश", "nav.Reports": "रिपोर्ट", "nav.Schools": "विद्यालय", "nav.Import students": "छात्र आयात",
  "nav.Library": "पुस्तकालय", "nav.Transport": "परिवहन", "nav.Certificates": "प्रमाणपत्र", "nav.Shared records": "साझा रिकॉर्ड",
  "nav.Users": "उपयोगकर्ता", "nav.School settings": "विद्यालय सेटिंग्स", "nav.Audit log": "ऑडिट लॉग", "nav.My account": "मेरा खाता",
  "tab.Home": "होम", "tab.Students": "छात्र", "tab.Attendance": "उपस्थिति", "tab.Homework": "गृहकार्य", "tab.Progress": "प्रगति",
  "tab.Leave": "छुट्टी", "tab.Account": "खाता", "tab.Timetable": "समय-सारणी", "tab.Library": "पुस्तकालय", "tab.Admissions": "प्रवेश", "tab.Reports": "रिपोर्ट",
  "Sign out": "साइन आउट", "Search students by name or admission no.": "नाम या प्रवेश संख्या से छात्र खोजें", "Open menu": "मेनू खोलें",
  "Notifications": "सूचनाएँ", "Mark all read": "सभी पढ़ा हुआ करें", "No notifications yet": "अभी कोई सूचना नहीं",
  "Dismiss": "बंद करें", "Loading…": "लोड हो रहा है…", "Retry": "फिर से कोशिश करें",
  "Sign in": "साइन इन", "Username": "उपयोगकर्ता नाम", "Password": "पासवर्ड", "Signing in…": "साइन इन हो रहा है…",
  "Sign in to EduPro": "EduPro में साइन इन करें", "School management for staff, parents and students.": "शिक्षकों, अभिभावकों और छात्रों के लिए विद्यालय प्रबंधन।",
  "My account": "मेरा खाता", "Appearance": "रूप", "Language": "भाषा", "Follow my phone": "मेरे फ़ोन के अनुसार", "Auto": "स्वचालित", "Light": "हल्का", "Dark": "गहरा",
  "Display": "प्रदर्शन",
  "My children": "मेरे बच्चे", "Attendance, results and fees at a glance.": "उपस्थिति, परिणाम और शुल्क एक नज़र में।",
  "Attendance": "उपस्थिति", "Results": "परिणाम", "Fees due": "बकाया शुल्क", "Paid": "चुकाया",
  "View profile": "प्रोफ़ाइल देखें", "Progress": "प्रगति", "Fees & receipts": "शुल्क और रसीदें",
  "Hi, {name}": "नमस्ते, {name}", "My progress": "मेरी प्रगति", "Report card": "रिपोर्ट कार्ड", "Timetable": "समय-सारणी", "Library": "पुस्तकालय",
  "Homework due ({n})": "बाकी गृहकार्य ({n})", "{n} to hand in online.": "{n} ऑनलाइन जमा करना है।", "Open homework": "गृहकार्य खोलें",
  "Nothing due": "कुछ बाकी नहीं", "To do": "करना है", "Handed in": "जमा किया", "Marked": "जाँचा गया", "Redo": "फिर से करें", "On paper": "कॉपी में",
  "Results, attendance and homework this year.": "इस वर्ष के परिणाम, उपस्थिति और गृहकार्य।",
  "Attendance this year": "इस वर्ष उपस्थिति", "Homework handed in": "जमा किया गृहकार्य", "Exam results over time": "समय के साथ परीक्षा परिणाम",
  "Attendance by month": "महीनेवार उपस्थिति", "Homework": "गृहकार्य", "Subjects": "विषय", "Full profile": "पूरी प्रोफ़ाइल", "All homework": "सारा गृहकार्य",
  "Missing": "जमा नहीं", "Late": "देर से", "Passed": "उत्तीर्ण", "Needs re-test": "पुनः परीक्षा आवश्यक",
  "Bills, payments and printable receipts for your children.": "आपके बच्चों के बिल, भुगतान और प्रिंट करने योग्य रसीदें।",
  "Billed": "कुल बिल", "Due": "बकाया", "Bills": "बिल", "Payments": "भुगतान", "Receipt": "रसीद", "Nil": "शून्य",
  "Welcome back": "फिर से स्वागत है", "Student Management": "छात्र प्रबंधन", "Sign in to continue to your school": "अपने स्कूल में जारी रखने के लिए साइन इन करें", "Forgot your password? Ask your school office to reset it.": "पासवर्ड भूल गए? स्कूल कार्यालय से रीसेट करवाएँ।", "Your whole school in one place": "आपका पूरा स्कूल एक जगह", "Attendance, homework, results and fees for every role.": "हर भूमिका के लिए उपस्थिति, गृहकार्य, परिणाम और फ़ीस।", "Theme": "थीम", "Dashboard look": "डैशबोर्ड रूप", "Menu": "मेनू", "Save menu": "मेनू सहेजें", "Role": "भूमिका", "Everyone in a role": "एक भूमिका के सभी", "One school": "एक स्कूल", "Getting started": "शुरुआत", "Getting Started": "शुरुआत", "Got it": "समझ गया", "View Guide": "गाइड देखें", "Hide Getting Started": "इसे छिपाएँ", "Show on home screen": "होम पर दिखाएँ", "Done": "हो गया",
  "Marks, attendance and homework": "अंक, उपस्थिति और गृहकार्य", "Bills and receipts": "बिल और रसीदें", "Ask for leave": "छुट्टी माँगें", "Tamil, Hindi or dark mode": "तमिल, हिन्दी या गहरा रूप",
  "Hand in homework online": "गृहकार्य ऑनलाइन जमा करें", "Your marks and attendance": "आपके अंक और उपस्थिति", "Reserve a library book": "किताब आरक्षित करें", "Today's timetable": "आज की समय-सारणी",
};

const DICTS = { en: {}, ta, hi };

export function translate(lang, key, vars) {
  const text = (DICTS[lang] && DICTS[lang][key]) || (key.startsWith("nav.") || key.startsWith("tab.") ? key.slice(4) : key);
  return vars ? text.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? "")) : text;
}

// t("Sign out"), t("Hi, {name}", { name }), t("nav.Home")
export function useT() {
  const { lang } = usePrefs();
  return (key, vars) => translate(lang, key, vars);
}
