# Attendance, Shifts & Salary — হাজিরা, শিফট ও বেতন
**Portal:** Pharmacy · **Menu:** শাখা ও স্টাফ → হাজিরা, শিফট ও বেতন · **Routes:** `/pharmacy/attendance` (tabs: আজ · আমার হাজিরা · শিফট · মাসিক শিট · বেতন) · **Who:** all roles; managers (owner, co_owner, GM, branch manager, manager) see আজ/শিফট/শিট; payers (managers + accountant) see বেতন; cashier/sales_staff only themselves · **Plan/add-on:** Pro+ (proposed) · **MVP phase:** 3

## 1. What it does
Phone-first staff time and pay for a small pharmacy. Staff clock in/out with one tap (PIN or selfie, or on a shared counter "kiosk" phone). Managers see today's board (in / late / not in / on leave), set the weekly roster (সকাল ৮–৩ / বিকাল ৩–১১ / ছুটি), approve shift swaps and correct days on the monthly sheet. At month end the salary tab calculates earned salary from attendance (absent days, late penalty), bonus/deductions and advances, and "বেতন দিন" pays it in 2 taps → payslip + Salary expense + account debit.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| My clock card | Today's shift, in/out time, late minutes | হাজিরা দিন (PIN) / ছবি দিয়ে (selfie) / ছুটি নিচ্ছি |
| Kiosk sheet | Shared phone: pick person → PIN → in/out | Clock |
| Selfie sheet | Camera demo | Shot → clock in |
| Tab আজ (TodayBoard) | Per staff of scope: status, in/out, late; for "not in": clock in (manager) / ছুটি মঞ্জুর / অনুপস্থিত | Mark |
| Tab আমার হাজিরা (MyMonth) | Own month: present/late/absent/leave/off; swap request | শিফট বদলের অনুরোধ |
| Swap sheet | Date, swap with whom, reason | Send |
| Tab শিফট (Roster) | Weekly grid per staff (tap day cycles সকাল → বিকাল → ছুটি), outlet per staff, pending swaps | Approve / reject |
| Tab মাসিক শিট (MonthSheet / StaffMonth) | Calendar per staff, tap a day → present/late/absent/leave/clear | Correct |
| Tab বেতন (Salary) | Month (default last month): basic, allowance, bonus, absent/late deductions, other deductions, earned, advance recovered, net, paid status | বেতন দিন (one / all unpaid) |
| SalaryEdit drawer | Salary (basic, allowance, method) · Advance (amount, method, note) · Bonus/Deduction | Save |
| PayConfirm Modal | Net amount, method/account | বেতন দিন |
| Payslip sheet | Printable payslip | Print |

## 3. User flows
1. **Clock in:** Rahim opens Attendance → হাজিরা দিন → server records `in` now; late = minutes after shift start; late only if > grace (10 min) → status `late`. Already in → "আজ আগেই হাজিরা দিয়েছেন".
2. **Clock out:** ছুটি নিচ্ছি → `out` set; hours shown.
3. **Manager correction:** monthly sheet → day → অনুপস্থিত/ছুটি → row with method `manager`, note "<name> সংশোধন".
4. **Swap:** Sumi requests swap with Farhana for tomorrow → manager approves → two one-day overrides exchange their shifts.
5. **Salary:** accountant → বেতন (last month) → reviews deductions → বেতন দিন → payslip, expense "বেতন — Rahim (অক্টোবর ২০২৬)" = earned, account debited by net (earned − advance), advances marked recovered.
6. **Advance:** owner gives ৳2,000 bKash advance → money out now (not an expense), recovered from next salary.

## 4. Business rules
- **Shifts:** morning 08:00–15:00, evening 15:00–23:00, off. Shift of a day = one-day override → weekly roster → off.
- **Day status:** row exists → its status; future → future; roster off → off; today without row → pending ("আসেননি"); past scheduled day without row → **absent**.
- **Late:** `late_min = max(0, clock_in − shift_start)`; late if `late_min > grace_min` (10). Clock-in on an off day allowed (note "ছুটির দিনে কাজ").
- **Salary calc (`salaryCalc`):** `per_day = basic / per_day_base (30)`; `absent_deduct = round(per_day × absent_days)`; `late_deduct = latePenalty ? round(per_day × 0.5 × floor(late_days / 3)) : 0` (3 late = ½ day); `gross = basic + allowance + bonus`; `earned = max(0, gross − absent_deduct − late_deduct − other_deduct)`; `advance_recovered = min(outstanding_advances, earned)`; `net = earned − advance_recovered`. Leave days are not deducted (approved leave).
- One payslip per staff per month; paying again → "এই মাসের বেতন আগেই দেওয়া হয়েছে". Basic must be set first.
- Pay posts: expense category Salary amount = **earned** (source `salary`, staff_id, payslip_id); money out = **net** from the account of the method (Cash/bKash/Nagad/Bank); advances recovered oldest first.
- Advance: money out immediately, `party_type staff`, not an expense; outstanding = amount − recovered.
- Swap approval: exchange the two staff's shifts for that date (overrides); reject keeps both.
- Scope: cashier/sales_staff see only themselves; managers see staff of their outlets; owner all.
- Selfie/PIN: the PIN must be the staff's own attendance PIN (prototype doesn't verify); selfie stored as proof (optional, privacy).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `shift_definitions` | pharmacy_id, key (`morning`/`evening`/`off`), name_bn, start_min, end_min | prototype `SHIFTS` constants — make configurable |
| `shift_rosters` | staff_member_id, outlet_id, weekday (0–6), shift_key | `wf_roster` |
| `shift_overrides` | staff_member_id, date, shift_key, reason, source (`swap`/`manager`) | `wf_shiftOverride` |
| `attendance_records` | id, pharmacy_id, staff_member_id, outlet_id, date, shift_key, clock_in, clock_out, late_min, status (`present`/`late`/`absent`/`leave`), method (`pin`/`selfie`/`manager`/`kiosk`), selfie_file_id, note, corrected_by | unique (staff_member_id, date); `wf_attendance` |
| `shift_swap_requests` | id, staff_member_id, date, with_staff_member_id, reason, status (`pending`/`approved`/`rejected`), decided_by, decided_at | `wf_swaps` |
| `attendance_rules` | pharmacy_id, grace_min, late_penalty (bool), per_day_base | `wf_rules` |
| `salary_configs` | staff_member_id, basic, allowance, method, effective_from | `wf_salary` |
| `salary_advances` | id, staff_member_id, amount, recovered, method, money_transaction_id, note, recovered_in_payslip_id, at | `wf_advances` |
| `salary_adjustments` | id, staff_member_id, month (`YYYY-MM`), kind (`bonus`/`deduction`), amount, note | `wf_salaryAdj` |
| `payslips` | id, staff_member_id, month, basic, allowance, bonus, absent_days, late_days, leave_days, absent_deduct, late_deduct, other_deduct, earned, advance, net, method, money_account_id, expense_id, paid_by, paid_at | unique (staff_member_id, month); `wf_payslips` |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| POST | `/api/v1/pharmacy/attendance/clock-in` | staff_id (self or kiosk), method, pin?, selfie? | record (`wf_clockIn`) | self / kiosk PIN / MANAGERS (`manager` method) |
| POST | `/api/v1/pharmacy/attendance/clock-out` | staff_id | record (`wf_clockOut`) | same |
| GET | `/api/v1/pharmacy/attendance/today?outlet_id=` | — | board | MANAGERS |
| GET | `/api/v1/pharmacy/attendance/month?staff_id=&month=` | — | days + summary (`attendanceSummary`) | self / MANAGERS / PAYERS |
| PUT | `/api/v1/pharmacy/attendance/{staffId}/{date}` | status present/late/absent/leave/clear, note | record (`wf_markDay`) | MANAGERS |
| GET/PUT | `/api/v1/pharmacy/rosters/{staffId}` | outlet_id, week[7] | (`wf_setWeekShift`, `wf_setRosterOutlet`) | MANAGERS |
| PUT | `/api/v1/pharmacy/shift-overrides` | staff_id, date, shift | (`wf_setDayShift`) | MANAGERS |
| POST | `/api/v1/pharmacy/shift-swaps` | date, with_staff_id, reason | request (`wf_requestSwap`) | self |
| POST | `/api/v1/pharmacy/shift-swaps/{id}/decision` | approve bool | (`wf_decideSwap`) | MANAGERS |
| PUT | `/api/v1/pharmacy/attendance/rules` | grace_min, late_penalty, per_day_base | (`wf_setRules`) | OWNERS |
| PUT | `/api/v1/pharmacy/salary-configs/{staffId}` | basic, allowance, method | (`wf_setSalary`) | PAYERS |
| POST | `/api/v1/pharmacy/salary-advances` | staff_id, amount, method, note | (`wf_giveAdvance`) | PAYERS |
| POST/DELETE | `/api/v1/pharmacy/salary-adjustments` (`/{id}`) | staff_id, month, kind, amount, note | (`wf_addSalaryAdj`, `wf_removeSalaryAdj`) | PAYERS |
| GET | `/api/v1/pharmacy/salary?month=` | — | calc per staff (`salaryCalc`) | PAYERS |
| POST | `/api/v1/pharmacy/payslips` | staff_id, month, method | payslip (`wf_paySalary`) | PAYERS |
| GET | `/api/v1/pharmacy/payslips/{id}/pdf` | — | PDF | PAYERS / self |

## 7. Backend responsibilities (not visible on screen)
- Clock-in uses **server time** (never device time); late computed server-side; unique per staff/day (idempotent).
- `SalaryService::pay()` transaction: lock staff's month (unique payslip), recompute calc, insert payslip, expense (Salary, earned), money transaction (net, account by method), advance recovery rows; reject if already paid or basic = 0.
- Scheduler: 23:59 daily `MarkAbsences` (optional materialise absent rows for scheduled staff without a record); 1st of month 09:00 notification "গত মাসের বেতন দিন" to payers.
- Events: `SalaryPaid` → staff SMS "বেতন ৳… দেওয়া হয়েছে" (optional), P&L cache bust; `SwapRequested` → notify managers; `SwapDecided` → notify both staff.
- Audit: Attendance corrected (before → after), Roster changed, Swap decided, Salary config changed, Advance given, Salary paid, Bonus/deduction added/removed.
- Privacy: selfie files private, auto-delete after 90 days (proposed).

## 8. Integrations with other modules
Staff (staff list, outlets, roles), Finance (salary expense, advances, accounts), P&L (Salary category; warning "এ মাসের বেতন এখনো খরচে আসেনি" — should link here, prototype links `/pharmacy/staff`), Staff performance (attendance count), Dashboard (none yet), Help (h-clock, h-shift, h-salary).

## 9. Edge cases
- Clock-out next day for the evening shift ending 23:00 (late stay past midnight) → allow out on next date for the same record.
- Staff works in two outlets → roster outlet per staff; per-day override outlet not modelled.
- Salary paid then attendance corrected → payslip stays; difference goes to next month as adjustment (proposed).
- Advance larger than earned → only earned recovered; rest carries over.
- New staff joining mid-month → per-day pro-rata of basic not modelled (all days before joining count as absent if rostered!) — needs `joined_at` handling.

## 10. Open questions
- Plan gating for attendance/salary (not gated in prototype).
- Leave types and paid/unpaid leave; weekly off rules.
- Overtime pay?
- Attendance PIN vs login OTP; GPS/geo-fence for clock-in?
- Late penalty rule "3 late = ½ day" fixed or configurable count?

## 11. Prototype reference
- Files: `src/portals/pharmacy/Attendance.jsx` (`useVisibleStaff`, `MyClockCard`, `SelfieSheet`, `KioskSheet`, `TodayBoard`, `MyMonth`, `SwapSheet`, `Roster`, `MonthSheet`, `StaffMonth`, `Salary`, `PayConfirm`, `SalaryEdit`, `PayslipSheet`; `MANAGERS`, `PAYERS`).
- Slice `workforce.js`: helpers `shiftOf`, `dayStatus`, `attendanceSummary`, `salaryCalc`, `SHIFTS`, `WEEKDAYS_BN`, `monthLabel`; actions `wf_ensure`, `wf_clockIn`, `wf_clockOut`, `wf_markDay`, `wf_setWeekShift`, `wf_setRosterOutlet`, `wf_setDayShift`, `wf_requestSwap`, `wf_decideSwap`, `wf_setSalary`, `wf_setRules`, `wf_giveAdvance`, `wf_addSalaryAdj`, `wf_removeSalaryAdj`, `wf_paySalary`.
- Demo: roster U2–U16, salaries `SALARY`, advances `ADV-1/2`, adjustments `SA-1/2`, swaps `SW-0/1`; Tanvir (U15) not in today.

- **সবাই এসেছেন (2026-11-15):** Today board — people whose shift has started (from 30 min before) and are not marked yet are pre-selected chips; tap a name to leave out who has not come → **N জন এসেছেন** (clock-in by manager). Absent / leave stay on each card (they cost pay). Shown only when 2+ people are waiting.


### ২০২৬-১১-২১ — বেতন কোন অ্যাকাউন্ট থেকে
বেতন দিন / অগ্রিম / বেতন ঠিক করার ফর্মে এখন মালিকের নিজের চালু অ্যাকাউন্টগুলো নাম ধরে দেখায় (সেটিংস → টাকার অ্যাকাউন্ট) — দুই ব্যাংকের কোনটা থেকে দিলেন, ঠিক সেটা থেকেই কাটে; বন্ধ অ্যাকাউন্ট দেখায় না। তালিকায় ও রসিদে অ্যাকাউন্টের নাম দেখায়। আগের বাঁধা তালিকা (ক্যাশ / বিকাশ / নগদ / ব্যাংক) সরানো হয়েছে। ব্যাকএন্ড: ../backend/changes-2026-11-21.md §6।
