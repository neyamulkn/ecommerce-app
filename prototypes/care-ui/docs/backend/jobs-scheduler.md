# Jobs & scheduler — every automated job

Laravel scheduler (`routes/console.php`) + Horizon queues. All times **Asia/Dhaka**. Every job is **idempotent** (dedupe key or "already handled" column — the prototype uses `remindedAt`, `prepayNoticeAt`, `adm_noShowWarned`, a `done` Set) and writes `automation_logs` (platform) or `audit_logs` (tenant) when it changes data. Tenant jobs iterate tenants in chunks and re-establish tenant context.

## Queues
| Queue | Priority | Used for |
|---|---|---|
| `sms-otp` | highest | OTP only |
| `critical` | high | sale side-effects that must be fast (stock alert, case update), payment webhooks |
| `sms` | normal | tenant & platform SMS (gateway rate ~40/min/gateway) |
| `whatsapp` | normal | WhatsApp messages |
| `notifications` | normal | bell / push fan-out, announcements |
| `ai` | normal | AI summaries, Rx scan OCR (`ai-rx-scan`), business assistant |
| `imports` | low | Excel / DGDA imports |
| `pdf` / `exports` | low | receipts, statements, payslips, report exports |
| `files` | low | virus scan, thumbnails |
| `offline-pos-sync` | high | offline sale uploads |
| `reports` | low | nightly aggregation |
| `default` | normal | everything else |

## Scheduled jobs
| Job | Schedule / trigger | Queue | What it does | Prototype origin |
|---|---|---|---|---|
| AutoCancelUnjoinedConsultJob | every minute | critical | Paid online consult (not chamber/review) still `confirmed/waiting` N min (`refund.autoCancelMin`, 15) after start with no visit → cancel, full refund to source, return quota booking, case back to `awaiting_doctor`/`ai`, one SMS to booker; log kind `cancel` | AutoRunner `cancel`, `doc_noShow(…,'auto')` |
| CreditExpiryReminderJob | daily 10:00 | sms | Patient refund credit expiring ≤ 7 days and not yet reminded → SMS "আপনার ৳… ক্রেডিটের মেয়াদ শেষ হবে …"; set `reminded_at`; log `credit` | AutoRunner `credits`, `fee_markAuto` |
| CreditExpireJob | daily 00:15 | default | Credits past `expires_at` → status expired (or auto-refund to origin — open) | `creditExpiry` |
| PartnerOverdueNoticeJob | daily 11:00 (once per 7 days per partner) | sms | Doctor↔partner account with overdue balance → polite SMS; bookings already fall back to "আগে টাকা" (computed at booking); set `prepay_notice_at`; log `overdue` | AutoRunner `partners`, `partnerAccount` |
| DoctorNoShowWarningJob | daily 08:00 (once per 30 days per doctor) | notifications | Doctor with ≥ `refund.noShowWarn` doctor no-shows in 30 days → admin warning row + bell; log `noshow` | AutoRunner `doctors`, `doctorNoShows` |
| BookingQuotaReset | none (month key) | — | Starter free bookings refill each month automatically because usage is keyed by `YYYY-MM`; admin "নতুন মাস" button only for support/testing | `quotaOf`, `fee_resetQuota` |
| CareFollowUpDueJob | every 15 min | sms | Care cases with `follow_up.status = scheduled` and `due ≤ now` → SMS "আপনি কেমন আছেন? ভালো / একই / খারাপ" with reply link; `sms = sent`; bell to the pharmacy "কেয়ার ফলো-আপ — <patient>" | `pcFollowupDueNow`, `followupDue` |
| DoctorFollowUpJob | daily 09:00 | sms / ai | Prescription follow-ups (`followups.due_on = today`, method ai/message) → check-in message to patient; answers → priority (green/yellow/red) report for the doctor | `followups`, `pat_checkin` |
| AppointmentReminderJob | every 5 min | sms | Reminders 24 h and 30 min before appointments (patient + booking pharmacy for assisted); join link for video | appointments |
| RefillReminderJob | daily 09:30 | sms | `refill_reminders.remind_on = today` and status scheduled → SMS refill reminder (tenant credit) → status `sent` | `sales_refills`, `sales_setRefillStatus` |
| PatientRefillSubscriptionJob | daily 07:00 | default | Active refill subscriptions with `next_date ≤ today` → create order to chosen pharmacy (Rx consent already given) → next_date += every_days; notify patient | `pat_runDueSubs`, `pat_runSub` |
| PatientDoseReminderJob | every minute (push) | notifications / sms | Dose times from Rx schedule + own times (`time_prefs`) → push/SMS per patient prefs, caregiver copy; refill heads-up `refillDaysBefore` days before supply ends | `pat_doseLog`, `pat_reminderPrefs` |
| WaitlistAvailabilityJob | on `StockReceived` + hourly | sms | Patient waitlist for a medicine at a pharmacy now in stock → notify ("Azithrocin 500 — Shifa Pharmacy-তে স্টক আছে") | `pat_waitlist`, `com_notes` NT-3 |
| ExpiryAlertJob | daily 07:30 | notifications | Batches expiring within `inventory.expiryAlertDays` (90) bucketed ≤30/31–60/61–90 + expired → bell, owner summary lines, sell-first suggestion; expired batches flagged not sellable | Stock buckets, notifications() exp |
| LowStockAlertJob | daily 08:00 + on sale | notifications | qty ≤ reorder → bell "N টা ওষুধ কম স্টকে"; out of stock list; optional auto reorder draft (`reorderAuto`) | notifications() low/out |
| OverdueDuesJob | daily 10:30 | notifications / sms | Customers with বাকি > 30 days → bell; if `notify.dueReminder` → due SMS (max one per customer per 3 days) | notifications() due, `sales_sendBulkSms` |
| OwnerDailySummaryJob | daily at `notify.ownerTime` (22:00) | sms / whatsapp | Today's sales, collected, due, profit, low stock, expiring → SMS/WhatsApp to owner; `owner_summary_log` | `sessionSendSummary`, `ses_summaryLog` |
| RecurringExpenseJob | daily 06:00 | default | Recurring templates due today: mode auto → post expense + account debit; mode confirm → add to confirm queue; `last_posted_month` | `fin_runAutoRecurring`, `fin_postRecurring` |
| FinanceAlertsJob | daily 06:30 | ai / notifications | Proactive alerts (sales falling N days, expense category up X%, cash shortage, overstock, near-expiry value, dues overdue) computed by code for the AI business assistant card | Assistant alerts, `fin_dismissed` |
| CustomerGreetingsJob | daily 09:00 | sms | Birthdays/anniversaries today → greeting SMS (tenant credit) once per year | `wf_occasions`, `wf_greeted`, `wf_markGreeted` |
| AttendanceAbsentJob | daily 23:55 | default | Scheduled shift with no attendance row → absent (prototype derives it); late flags | `wf_attendance` rule |
| QuoteExpiryJob | hourly | default | Quotations past `valid_till` → `expired` | `sales_quotes` |
| LiquidationExpiryJob | daily 00:30 | default | Liquidation listings past `valid_till` → withdrawn | `stk_liquidations` |
| SupplierDealExpiryJob | hourly | default | Deals past `valid_till` → `ended` | `sup_deals` |
| SellFirstExpiryJob | daily 00:40 | default | Sell-first pushes for batches sold out/expired → inactive | `stk_sellFirst` |
| SupplierDemandDigestJob | daily at `net_settings.digestTime` (18:00) | notifications / sms | Normal-restock demand of connected/preferred pharmacies → one digest per supplier (urgent requests go instantly) | `net_settings.digestTime`, `urgentInstant` |
| SupplierDailySummaryJob | daily 20:00 | sms | Supplier owner summary (orders, collections, visits) when `notify.dailySummary` | `sup_profile.notify` |
| MonthlyStatementJob | 1st of month 02:00 | pdf / notifications | Build supplier↔pharmacy statements for connected pairs; notify both sides | `statements` |
| SubscriptionInvoiceJob | daily 01:00 | default | Create SaaS invoices for subscriptions renewing today (plan + add-ons − coupon − credit) | `adm_jobs` subscription-invoice |
| InvoiceOverdueJob | daily 01:30 | sms | due → overdue; reminders; expire/suspend per policy | `adm_invoices` |
| TrialEndingReminderJob | daily 09:00 | sms | Trials ending in 3 / 1 days → owner SMS + bell | `stk_plan.trialDaysLeft` |
| LicenceExpiryReminderJob | daily 08:30 | sms | Pharmacy/supplier licence expiry 60/30/7 days → reminder; expired → unverified + admin queue | Onboarding hint "৬০ দিন আগে" |
| ExpireSupportAccessJob | every 5 min | default | Support access past `until` → expired + audit "Support Access মেয়াদ শেষ" | `adm_setSupportAccess`, AU-1 |
| WeeklySettlementJob | Monday 02:00 | default | Build doctor/pharmacy settlements for last week's completed platform consults & delivered orders | `adm_settlements` |
| RefundStatusPollJob | every 30 min | critical | Poll gateway for `processing` refunds older than 1 h → done/failed | `pat_refunds` |
| SmsLowBalanceJob | hourly | notifications | Tenant SMS wallet ≤ `low_at` → owner bell + SMS (platform-paid) | `adm_smsUsage.lowAt` |
| DemandAggregationJob | nightly 03:30 | reports | Aggregate requests, lost demand, searches → `demand_zone_daily`, `demand_split_daily` | `sup_demandZones`, `sup_demandSplit`, `cp_searches` |
| BuildGrowthLeadsJob | nightly 03:45 | reports | Unclaimed suppliers/pharmacies from tenant books → leads with score | `adm_unclaimed*` |
| DuplicateDetectionJob | nightly 04:00 | reports | Same phone / similar name → duplicate candidates | `adm_duplicates` |
| CommunityPulseJob | nightly 03:00 + hourly light | reports | Trending conditions, area demand, unanswered questions, first-answer time, active members, reports/day | `cp_pulse` |
| CommunityPollCloseJob | every 15 min | default | Polls past `endsAt` → closed, results visible | post.poll.endsAt |
| OrganizationUsageJob | nightly 02:30 | reports | Monthly usage counters per org (invoices, SKUs, AI scans, outlets, staff) | `adm_pharmacies.usage` |
| AiUsageRollupJob | nightly 02:45 | reports | AI calls → cost per tenant/month | `adm_aiUsage` |
| DailyPlatformMetricsJob | nightly 01:15 | reports | Tenants, active users, MRR today | Dashboard |
| RevenueSnapshotJob | 1st of month 00:30 | reports | MRR, churn, tenants, AI cost for last month | `adm_revenueSeries` |
| TicketSlaJob | every 15 min | notifications | Tickets past SLA → flag + Support bell | `adm_tickets` |
| PartnerVisitReminderJob | daily 08:00 | notifications | Leads with `next_visit_on = today` → push to agent | `ptn_leads.nextVisit` |
| QueueHealthJob | every minute | default | Horizon metrics → `queue_health`; alert on failed spike | `adm_jobs` |
| BackupJob / BackupMonitorJob | daily 03:00 / 06:00 | — | Full backup off-site; verify; monthly restore test | `adm_backups` |
| DemoTenantResetJob | daily 04:30 | default | Reset demo tenant from seed (tours, sales demos) | demo `reset` |
| PruneJob | daily 05:00 | default | Expired OTPs, temp uploads (24 h), old bell notifications (90 d), Horizon trim | — |

## Event-triggered (queued) jobs
| Job | Trigger | Queue | What it does |
|---|---|---|---|
| SendSmsJob / SendWhatsAppJob | any notification needing SMS | sms / whatsapp | template, credit debit, gateway, fallback, DLR |
| SaleSideEffectsJob | `SaleCompleted` | default | receipt SMS (if chosen), loyalty points, refill reminders, staff stats, care case update, dispensing register (if not inline), analytics — "sale finishes instantly, rest queued" (POS brief) |
| OfflineSyncJob | `/offline/sync` upload | offline-pos-sync | apply queued sales in order; oversell alerts |
| RxScanJob | upload with `ai_scan` | ai | OCR (Google Vision) + matching + confidence colour; low confidence → review queue |
| InvoiceScanJob | purchase invoice photo | ai | lines from supplier invoice image |
| CareSummaryJob | `CareAssessed` (non-red) | ai | AI plain-language summary (timeout → rules-only text) |
| BusinessAssistantJob | `/assistant/ask` | ai | deterministic numbers + AI wording, "হিসাব থেকে" source |
| ImportSheetJob / DgdaImportJob | import created | imports | validate, preview, apply |
| GeneratePdfJob | statement, payslip, challan, receipt PDF, referral/advice slip | pdf | render Bangla PDF |
| ExportJob | report export | exports | CSV/XLSX → notification with link |
| ScanUploadedFileJob / ThumbnailJob | file uploaded | files | MIME/AV scan, EXIF strip, thumbs |
| FanOutAnnouncementJob | `AnnouncementPublished` | notifications | bell to audience in chunks |
| MrpChangeFanOutJob | `MrpPublished` / `MrpNoticePublished` | notifications | notify pharmacies stocking the medicine + price suggestions |
| DealFanOutJob | `DealPushed` | notifications / sms | deal to selected pharmacies |
| RecomputeSearchIndexJob | `GlobalMedicineUpdated` / merge | default | search_text, phonetic_key, tenant copies |
| LocationMergeRelinkJob | location merge | default | re-point rows to the surviving location |
| ApplyClaimLinksJob | `SupplierClaimed` | default | link pharmacy supplier rows, notify pharmacies |
| CommissionForConversionJob | first `SaasInvoicePaid` of an attributed org | default | partner commission pending; referral qualification |
| FakeMedClusterJob | `CommunityReported` (fake_med) | default | 3+ same medicine+batch → pending area alert |
| AutoHideReportedPostJob | `CommunityReported` | default | hide at N open reports (`cp_rules.autoHide`) |

## Notes
- The prototype runs the first four rows in the browser (`src/ui/AutoRunner.jsx`, every 60 s) and lists them on Admin → ফি ও প্ল্যান → অটোমেশন; the real build moves them to the scheduler with the same rules and log texts.
- Jobs that send customer SMS check tenant SMS credit and quiet hours (22:30–08:00) except OTP/emergency/owner summary.


## Pharmacy automation (see pharmacy/automation.md)
| Job | When (Asia/Dhaka) | Queue | What |
|---|---|---|---|
| RecalcReorderLevels | daily 05:00 | reports | reorder level per medicine/outlet = daily × (delivery + 4); manual levels kept; festival uplift |
| BuildTodayOrder | daily 07:00 | reports | suggested order per supplier → owner push "আজকের অর্ডার তৈরি" |
| LeakWatch | daily 02:00; owner SMS Sat 21:00 | reports | cash short / voids / discounts / count shortages → leak_alerts |
| SendDueReminders | daily 10:00 (rule day) | sms | due SMS with pay link; skips no-phone / opted-out |
| ExpireRefillHolds | hourly | default | release refill holds past 24 h |
| InboundSmsHandler | webhook | sms | "1" → refill hold, "STOP" → opt-out |

## Added 2026-11-15
- **WarehousePlanJob** (nightly, per warehouse): computes send/buy lines from outlet demand + season/festival + open transfers/POs; notifies the warehouse manager. Rules: backend/changes-2026-11-15.md §4.
- **DayCloseJob** (every 5–15 min, per outlet): roll over a register opened before today (auto close "uncounted" at 23:59:59 of that day, open today 00:00 with expected cash; idempotent per outlet + day); at closing time → counter reminder (if counting required) + owner night summary once a day. Rules: backend/changes-2026-11-15.md §10.

| MonthEndReminder | 1st of month 09:00 | default | Owner push / in-app: "গত মাসের হিসাব বন্ধ করুন" + open checklist count (changes-2026-11-21 §5) | monthReport |
| UnexplainedCashShortAlert | daily after day close | default | Unexplained cash short in the month > ৳1,000 → notify owner once (§5) | monthReport.shorts |

## Patient medicine care (changes-2026-11-26 §রো৪–রো৬)
| Job | Schedule | Queue | What | Prototype |
|---|---|---|---|---|
| CareAutoOrders | hourly | default | patient_care_plans buy=auto: running out, no open order, no new Rx since last order, not in a packet, not awaiting "চলবে?" → order (auto=1) + guardian notice (changes-2026-11-26 §রো৫–৬) | careAutoDue |
| AssumeOffAppReceived | hourly | default | off-app pharmacy order accepted ≥ 3 days, no answer → delivered, received_by = assumed (guardian can undo) (§রো৫) | receiptAsk |
| DoseReminderPush | every minute | critical | dose time → push with actions taken / snooze 30 / dismiss; basic phone → SMS, reply "1" = taken (§রো৪) | dosesFor |
| SupplierOrderRhythm | nightly | default | per supplier outlet: median gap, order weekday, late / stopped (অর্ডার কমেছে) and next_expected_on (আজ অর্ডারের দিন) — one pass | rhythmOf, orderingLess, orderDueToday |
