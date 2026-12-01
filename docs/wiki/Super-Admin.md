# Super admin

The super admin runs EduPro for **every school**. They set up schools and logins and decide how EduPro looks and which menus each role sees. They don't run any school's day.

## Your menu

**Home** (dashboard for all schools), **Students**, **Admissions**, **Reports**, **Schools**, **Users**, **School settings** and **Audit log**.

The day-to-day school pages are hidden from your menu by default: Attendance, Announcements, Homework, Timetable, Calendar, Leave requests, Class insights, Publish results, Promote students, Certificates, Shared records, Library and Transport. You can add any of them back under **My account → Menu**.

## First-time setup (in this order)

1. **Add each school:** **Schools → Add school.**
   - Give it a name and a short **code** (for example `GVPS`).
   - The code starts every admission number (`GVPS-2026-00001`), so it must be unique and can't be shared.
2. **Set the school's rules:** **School settings**, pick the school.
   - Currency and time zone
   - When the academic year starts
   - Weekly off days, terms and holidays
   - Grading scale and pass mark
   - Library fine, loan days and book limit
   - Whether late homework is accepted
   (The principal can also do this for their school.)
3. **Create staff logins:** **Users**, pick the role tab, then **New *role*** (see [[Logins and passwords|Workflow-Logins]]).
   - **Principal** and **School admin:** link them to their school.
   - **Teacher:** add the classes they teach (school, class, section).
   - **Librarian:** link them to their school.
4. **Create family logins.**
   - **Parent:** on **Users**, find and link their children.
   - **Students:** use **Users → Student tab → Logins for a class**. Usernames are admission numbers. The passwords are shown once, so download the CSV.
5. **Choose the look and menus.**
   - **My account → Dashboard look:** the look everyone sees, and which roles may change their own.
   - **My account → Menu:** what each role sees (see [[Menus, looks and themes|Workflow-Menus-and-Themes]]).

## Everyday work

| Task | Where |
| --- | --- |
| See all schools at a glance | **Home**; use the **All schools** box to narrow to one |
| Review and decide applications | **Admissions** (see [[Admissions and enrolment|Workflow-Admissions]]) |
| Find any student | Search in the top bar, or **Students** |
| Reports (fee defaulters, low attendance, class lists) as CSV | **Reports** |
| Reset someone's password, deactivate a login | **Users → ⋯** |
| Give one person extra rights | **Users → edit person**: *Can import students* (teacher/principal), *Runs the library*, *Manages school buses* (teachers) |
| See who changed what | **Audit log** |
| Edit or deactivate a school | **Schools → ⋯**. A school can only be deleted when it has no records. |

## Good to know
- Only the super admin can manage **schools**, **user accounts** and the **audit log**.
- Hiding a menu item doesn't take away a permission. You can still open a hidden page from a link or by its address.
