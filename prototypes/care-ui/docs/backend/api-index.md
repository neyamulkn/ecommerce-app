# API index — every endpoint (derived from every store / slice action)

Base `/api/v1`. Auth = Sanctum. Tenant APIs resolve `organization_id` from the active membership and `X-Outlet-Id` header (validated against scope). Responses through `ApiResponse` + API Resources; lists paginated (`?page`, `?per_page`), filters as query params. Permission column uses role groups from `cross/roles-permissions.md` (MGMT, SELLERS, BACK, PURCHASE, INVENTORY, CLINICAL, MONEY, OWNERS) and permission keys (`void`, `return`, …); `+pro`, `+ent` = plan tier, `+addon:x` = add-on. Client-only prototype actions (no endpoint): `sendToPos`, `clearPosDraft`, `setLang` (→ preferences), `reset` (demo), `sales_setNetDown`, `doc_switch`, `pat_setMember`, `com_setMe`, `wf_ensure`, `doc_ensureDemo`, `pat_ensure*`, `com_migrate`, simulate/demo actions (`pcSimulate*`, `stk_simulateLiquidationInquiry`, `doc_simulateAnswer`, `pat_demoBuildCart`).

## Auth, session, me
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| POST | /auth/otp | send OTP | public, throttled | Login |
| POST | /auth/verify | verify, return token + memberships | public | sessionLogin |
| POST | /auth/register-owner | new pharmacy owner | valid OTP | Login step new |
| POST | /auth/select-membership | choose tenant | auth | — |
| POST | /auth/logout | revoke | auth | sessionLogout |
| GET | /me · /me/access | user, role, plan, addons, perms, scope, outlets | auth | accessOf |
| PATCH | /me/outlet | working outlet / all | scope rule | sessionSetOutlet |
| GET/PATCH | /me/preferences | lang, theme, simple mode, POS prefs | auth | setLang, sales_setPosPrefs |
| GET | /notifications · POST /notifications/read | bell | auth | sessionMarkRead |

## Pharmacy — onboarding, settings, plan
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| GET/PUT | /pharmacy/onboarding/draft | wizard draft | owner | sessionSaveSetup |
| POST | /pharmacy/onboarding/complete | finish setup (catalog, opening stock, staff, settings) | owner | sessionCompleteSetup |
| GET | /pharmacy/settings | all sections | OWNERS | stk_settings |
| PATCH | /pharmacy/settings/{section} | update key(s) | OWNERS | stk_setSetting |
| POST | /pharmacy/subscription/upgrade | plan checkout | owner | sessionUpgrade, stk_setPlan |
| POST | /pharmacy/subscription/addons/{key} | add-on on/off | owner | sessionToggleAddon, stk_toggleAddon |
| GET | /pharmacy/billing/invoices · POST /{id}/pay | own SaaS invoices | owner | — |
| GET/POST/PATCH | /pharmacy/outlets | outlets | owner (+ent for >1) | stk_outlets |
| POST | /pharmacy/devices | register counter device | MGMT | — |
| POST | /pharmacy/owner-summary/send | daily summary now | owner | sessionSendSummary |
| GET | /pharmacy/dashboard · /dashboard/outlets | KPIs, all-outlet comparison | role-aware | Dashboard |
| GET | /search?q= | global search | tenant user | menu.js search |

## Pharmacy — staff, permissions, audit
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| GET | /pharmacy/staff | staff + stats | MGMT | stk_staff |
| POST | /pharmacy/staff | invite | MGMT (plan limit) | stk_inviteStaff |
| PATCH | /pharmacy/staff/{id} | role, outlets, status, pos_mode | MGMT | stk_updateStaff |
| GET | /pharmacy/roles | matrix | MGMT | ROLES, PERMS |
| PATCH | /pharmacy/roles/{role}/permissions | toggle | OWNERS +pro | stk_togglePerm |
| POST | /pharmacy/overrides | manager PIN/OTP approval token | approver with perm | recordDiscountOverride |
| GET | /pharmacy/audit · /audit/export | audit log | OWNERS/MGMT | stk_audit, sales_audit, stk_log |

## Pharmacy — catalog & packaging & price
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| GET | /medicines/search · /pharmacy/medicines | list/search with stock | tenant user | searchMeds |
| POST | /pharmacy/medicines | add (from global or private + submission) | BACK | addCatalogMedicine |
| PATCH | /pharmacy/medicines/{id} | edit (rack, reorder, posUnit, maxDisc, price) | BACK | updateCatalogMedicine |
| POST | /pharmacy/medicines/{id}/pack-versions | new pack chain version | BACK | addPackVersion |
| POST | /pharmacy/units | custom unit (private) | BACK | addCustomUnit |
| POST | /pharmacy/units/{id}/submit | send unit to admin | BACK | submitCustomUnit |
| POST | /pharmacy/price-updates | apply price change (company/scope) | BACK | applyPriceUpdate |
| GET | /pharmacy/price-updates | history + MRP suggestions | BACK | sales_priceHistory |
| POST | /pharmacy/price-suggestions/{id}/apply | apply supplier/admin MRP | BACK | net_applySupplierMrp |
| POST | /pharmacy/barcodes | link barcode | SELLERS/BACK | sales_linkBarcode, stk_linkBarcode |
| PATCH | /pharmacy/medicines/{id}/rack · POST /pharmacy/racks | move rack / add rack | INVENTORY | stk_moveRack, stk_addRack |
| POST | /pharmacy/imports · GET /{id} · POST /{id}/apply | Excel opening stock / medicines | BACK | importOpeningStock |

## Pharmacy — POS, sales, returns, register
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| POST | /pharmacy/sales | complete sale (lines, payments, customer, rx/case, services, override token, client_uuid) | SELLERS, open register | completeSale (+ sales_recordDispensing, sales_addRefills) |
| GET | /pharmacy/sales · /{id} | history, filters (due, voided, offline) | SELLERS (own_shift scope) | Sales |
| PATCH | /pharmacy/sales/{id}/note | annotate | SELLERS | annotateSale |
| POST | /pharmacy/sales/{id}/void | void with reason | `void` | sales_voidSale |
| POST | /pharmacy/sales/{id}/returns | return lines (condition → quarantine) | `return` | saveSaleReturn |
| POST | /pharmacy/sales/{id}/receipt-sms | send receipt | SELLERS | sales_sendSms(kind receipt) |
| GET/POST | /pharmacy/held-sales | list / hold | SELLERS (holdLimit) | holdSale |
| POST | /pharmacy/held-sales/{id}/resume · DELETE | resume / delete | SELLERS | resumeHeldSale, deleteHeldSale |
| POST | /pharmacy/register/open | open with cash | SELLERS | registerOpen |
| POST | /pharmacy/register/cash | cash in/out | SELLERS | registerCash |
| POST | /pharmacy/register/close | day close (counted per method) | `close_register` | registerClose |
| GET | /pharmacy/register · /closings | current + history | SELLERS/MONEY | sales_closings |
| GET/POST/PATCH | /pharmacy/quotations · /{id}/status | quotes (draft/sent/converted/expired) | CLINICAL +pro | sales_saveQuote, sales_setQuoteStatus |
| POST | /pharmacy/quotations/{id}/to-pos | convert to cart | CLINICAL | sendToPos |
| GET | /pharmacy/refills · PATCH /{id} | refill reminders | SELLERS | sales_setRefillStatus |
| GET | /pharmacy/dispensing-register | DGDA registers (dispensing, controlled, destruction) | CLINICAL, inventory_manager | reg_dispensing, stk_destruction |
| GET | /pharmacy/offline/snapshot · POST /offline/reserve-numbers · POST /offline/sync | offline POS | SELLERS | sales_nextOfflineId, sales_queueSale, sales_syncBatch, sales_syncPending |
| GET · PATCH | /pharmacy/stock-alerts/{id} | oversell alerts | MGMT/INVENTORY | sales_resolveStockAlert |

## Pharmacy — customers, dues, loyalty, SMS
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| GET/POST | /pharmacy/customers | list / quick add (dedupe by phone) | SELLERS | sales_addCustomer |
| PATCH | /pharmacy/customers/{id} | name, phone, limit, discount | SELLERS (limit: `credit_limit`) | sales_updateCustomer |
| POST | /pharmacy/customers/{id}/payments | collect due | SELLERS/MONEY | receiveCustomerPayment, stk_recordPayment |
| GET | /pharmacy/customers/{id}/ledger · /last-purchase | ledger, "আগের মতো দিন" | SELLERS | — |
| POST | /pharmacy/sms · /sms/bulk | due/refill/quote SMS | SELLERS / MGMT | sales_sendSms, sales_sendBulkSms |
| GET/PATCH | /pharmacy/loyalty/settings | points rule | MGMT | wf_setLoyalty |
| POST | /pharmacy/customers/{id}/redeem | points → code | SELLERS | wf_redeemPoints |
| PATCH | /pharmacy/redemptions/{id} | used/cancelled | SELLERS | wf_setRedemption |
| CRUD | /pharmacy/customer-groups · POST /{id}/members | groups | MGMT | wf_saveGroup, wf_deleteGroup, wf_toggleMember |
| POST | /pharmacy/greetings/mark | greeted | system/MGMT | wf_markGreeted |

## Pharmacy — stock control
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| GET | /pharmacy/stock?tab=low\|out\|expiring\|rack | stock view, buckets ≤30/31–60/61–90/expired | INVENTORY (+view_cost for value) | Stock |
| GET | /pharmacy/movements | stock movements | INVENTORY | movements, stk_movementHistory |
| POST | /pharmacy/adjustments | adjust with reason | `stock_adjust` | stk_adjust |
| POST | /pharmacy/stock-counts · PATCH /{id}/lines · POST /{id}/post · DELETE | stock count | INVENTORY | stk_startCount, stk_setCountLine, stk_postCount, stk_cancelCount |
| POST | /pharmacy/quarantine | বিক্রি বন্ধ রাখুন | INVENTORY | stk_quarantine |
| POST | /pharmacy/quarantine/{id}/release | আবার বিক্রি চালু | INVENTORY | stk_releaseQuarantine |
| PATCH | /pharmacy/quarantine/{id} | status supplier/disposed | INVENTORY | setQuarantineStatus |
| POST | /pharmacy/quarantine/{id}/destroy | destruction register (method, witness) | INVENTORY | stk_destroy |
| POST | /pharmacy/sell-first · DELETE /{id} | sell-first push to POS | INVENTORY | stk_setSellFirst, stk_stopSellFirst |
| POST | /pharmacy/short-expiry-alerts | accept short expiry with reason | PURCHASE | stk_logShortExpiry |
| POST | /pharmacy/transfers · POST /{id}/{step} | transfer draft → approve → dispatch → receive | INVENTORY +ent (`approve_transfer`) | stk_createTransfer, stk_transferStep |
| POST | /pharmacy/liquidations · POST /{id}/accept-inquiry · DELETE | dead stock on network | BACK +pro | stk_listLiquidation, stk_acceptLiquidation, stk_withdrawLiquidation |

## Pharmacy — purchase, suppliers, requests
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| POST | /pharmacy/purchases | purchase entry (batches, WAC, due) | PURCHASE (`approve_purchase` if required) | savePurchase |
| POST | /pharmacy/purchases/scan | supplier invoice photo/PDF → read lines (add-on `ai_scan`, queue `ocr`); returns the shape in `src/portals/pharmacy/purchase/invoiceScan.js` | PURCHASE | scanInvoice |
| GET | /pharmacy/medicines/{id}/last-purchase?unit= | last purchase rate for prefill + price-jump warning | PURCHASE | lastRateOf |
| GET | /pharmacy/purchases · /{id} | history, reprint | PURCHASE | PurchaseHistory, stk_pastPurchases |
| POST | /pharmacy/purchase-returns | return to supplier | PURCHASE | stk_purchaseReturn |
| POST | /pharmacy/expiry-claims · PATCH /{id} | claim / decision mirror | PURCHASE | stk_createClaim, stk_decideClaim |
| POST | /pharmacy/challans · POST /{id}/{step} | return challan by supplier (basis) | PURCHASE | stk_createChallan, stk_challanStep |
| GET/POST | /pharmacy/suppliers | list / add local supplier | PURCHASE | stk_addSupplier |
| POST | /pharmacy/suppliers/{id}/payments | pay supplier | PURCHASE/MONEY | paySupplier, stk_recordPayment |
| POST | /pharmacy/suppliers/{id}/invite | invite to platform | PURCHASE | inviteSupplier |
| POST | /pharmacy/suppliers/connect · POST /connect-requests/{id}/accept | platform supplier connect | PURCHASE | stk_requestConnect, stk_acceptConnect |
| POST | /pharmacy/schemes | supplier scheme | PURCHASE | stk_addScheme |
| POST | /pharmacy/supplier-statements/{id}/answer | confirm/dispute | PURCHASE/accountant | stk_answerStatement |
| POST | /pharmacy/supplier-requests | request to suppliers (visibility, urgent) | PURCHASE | sendSupplierRequest |
| POST | /pharmacy/supplier-requests/{id}/accept | accept offer → PO | PURCHASE | acceptOffer |
| POST | /pharmacy/purchase-orders | direct PO | PURCHASE | createPO |
| POST | /pharmacy/purchase-orders/{id}/receive | মাল বুঝে নিন (accepted qty) | PURCHASE/store | receivePO |
| GET/POST | /pharmacy/requests | medicine requests / lost demand (aggregated) | ALL | addRequest, net_recordDemand |
| PATCH | /pharmacy/requests/{id}/status | planned/ordered/received | ALL/PURCHASE | setRequestStatus |
| POST | /pharmacy/requests/{id}/outcome | outcome log | ALL | net_logOutcome |
| POST | /pharmacy/requests/{id}/escalate | to suppliers | PURCHASE | stk_escalateRequest |
| POST | /pharmacy/requests/{id}/match | match unknown → medicine | BACK | stk_matchRequest |
| POST | /pharmacy/requests/{id}/create-medicine | create medicine from request | BACK | stk_createMedicineFromRequest |
| POST | /pharmacy/requests/{id}/close | cancelled/unable/sourced_elsewhere | PURCHASE | stk_closeRequest, stk_fulfillExternally |
| POST | /pharmacy/requests/{id}/reserve | তুলে রাখুন for customer | SELLERS | pcReserveRequest |
| POST | /pharmacy/requests/notify-all | notify waiting customers | SELLERS | pcNotifyAll |

## Pharmacy — network, online orders, P2P
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| GET/PATCH | /pharmacy/network/settings | sharing level, auto-share, digest | MGMT +pro | net_setSettings |
| GET | /pharmacy/network/nearby?medicine_id= | nearby pharmacies (sharing projection) | SELLERS | nearbyView |
| POST | /pharmacy/network/nearby-action | আনিয়ে নিন / কাস্টমারকে পাঠান / কল (log + SMS map link) | SELLERS | net_nearbyAction |
| POST | /pharmacy/network/reviews | publish to public network | MGMT | net_publishReview |
| POST | /pharmacy/p2p · PATCH /{id}/status · POST /{id}/deliver · /receive · /settle | P2P stock between pharmacies | BACK +pro | pcRequestP2P, pcSetP2PStatus, pcDeliverP2P, pcReceiveP2P, pcSettleP2P |
| GET | /pharmacy/online-orders | incoming orders | CLINICAL +pro | orders |
| PATCH | /pharmacy/online-orders/{id}/status | অর্ডার নিন → preparing → ready → out → delivered | CLINICAL | setOrderStatus |
| PATCH | /pharmacy/online-orders/{id} | edit lines/charge | CLINICAL | pcPatchOrder |
| POST | /pharmacy/online-orders/{id}/reject | reject with reason | CLINICAL | pcRejectOrder |
| POST | /pharmacy/online-orders/{id}/quote | photo order → cart quote | CLINICAL | net_quotePhotoOrder |
| POST | /pharmacy/online-orders/{id}/to-pos | bill it | CLINICAL | sendToPos |
| GET/PUT | /pharmacy/delivery-settings | areas, charge, hours | MGMT | pcSetDelivery |

## Pharmacy — Rx, scan, care desk, doctor network
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| POST | /pharmacy/rx/lookup | by code / QR / phone → OTP | CLINICAL +pro | Rx Inbox |
| POST | /pharmacy/rx/access-request | ask patient (OTP "Allow once") | CLINICAL | pat_accessRequests |
| GET | /pharmacy/rx · /{id} | inbox (granted Rx only) | CLINICAL | prescriptions.access |
| POST | /pharmacy/rx/{id}/to-pos | unfilled items → cart | CLINICAL | rxToPos |
| POST | /pharmacy/rx-scans | AI scan (image → lines) | CLINICAL +addon:ai_scan | pcSaveScan |
| POST | /pharmacy/patients | quick patient for care/Rx | CLINICAL | pcAddPatient |
| POST | /pharmacy/reminders | refill/follow-up reminder SMS | SELLERS | pcSendReminder |
| — | care-cases endpoints | see `cross/care-case.md` | CLINICAL +addon:ai_care | pcOpenSharedCase, pcCaseSold, pcFollowupDueNow, pcFollowupReply, pcCaseToDoctor, pcWaiveCareFee, pcSetCareSettings |
| POST | /care/assess · GET /care/questions | engine | see ai-care-engine | assess |
| POST | /appointments/{id}/mark-paid | counter paid visit fee | CLINICAL | pcMarkApptPaid |
| POST | /appointments/{id}/pay-link | bKash link SMS | CLINICAL | pcSimulateBkashPay |
| GET/PUT | /pharmacy/doctor-links · POST /invite | doctor network | MGMT +pro | pcSetDoctorLink, pcInviteDoctor |
| GET | /pharmacy/doctor-orders · POST /{id}/supply | doctor's chamber orders on credit | MGMT | pcSupplyDoctorOrder |
| POST | /pharmacy/doctor-ledger/{doctor}/payments | doctor paid pharmacy | MGMT | pcDoctorPayment |
| GET/POST | /pharmacy/consult-bills · POST /{id}/pay | consult bills owed to doctors | MGMT | pcAddConsultBill, pcPayConsultBill |
| GET | /pharmacy/courses · POST /{id}/lessons/{idx}/done · POST /{id}/quiz | learning | ALL (+addon:learning for courses) | pcLessonDone, pcQuizScore |
| POST | /pharmacy/help/{topic}/toggle | user guide learned | ALL | wf_helpToggle |
| GET | /learn/courses · /learn/courses/{id} · /learn/me | Academy catalog (by portal audience), course, my courses | auth | coursesFor, AcademyHome |
| POST | /learn/courses/{id}/join · /lessons/{idx}/done · /quiz | enroll/buy, sequential lesson done, server-scored quiz → certificate | auth | lx_join, lx_lesson, lx_quiz |
| GET | /learn/certificates/{code} | public certificate verify | public | Certificate |
| POST | /pharmacy/learn/assign | give course to staff | MGMT | lx_giveStaff |
| POST · PATCH | /learn/partner-apps · /admin/learn/partner-apps/{id} | partner application, admin decision (no payouts) | auth throttled · P | lx_apply, lx_decideApp |

## Pharmacy — finance, P&L, AI business, planner
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| GET | /pharmacy/accounts | balances | MONEY | stk_accounts |
| POST | /pharmacy/accounts/transfer | account transfer | MONEY | fin_transfer |
| POST | /pharmacy/owner-entries | capital in / drawings | OWNERS | fin_ownerEntry |
| GET/POST | /pharmacy/expenses | list / add (receipt, approval if staff over limit) | MONEY (+SELLERS create pending) | fin_addExpense, addExpense |
| POST | /pharmacy/expenses/{id}/decide | approve/reject | `approve_expense` | fin_decideExpense |
| CRUD | /pharmacy/recurring-expenses · PATCH /{id}/toggle | templates | MONEY | fin_saveRecurring, fin_toggleRecurring |
| POST | /pharmacy/recurring-expenses/{id}/post · /skip | confirm queue | MONEY | fin_postRecurring, fin_skipRecurring |
| PUT | /pharmacy/finance/settings | payment charges %, approval limit | OWNERS | fin_setCharge, fin_setApprovalLimit |
| GET | /pharmacy/finance/cash-flow · /dues · /payments | statements | MONEY | Finance tabs, stk_payments |
| GET | /pharmacy/profit-loss?preset=&compare= | P&L (WAC), breakdowns, export | MONEY +view_cost | ProfitLoss |
| GET | /pharmacy/reports/{key} | medicine/category profitability, supplier comparison, purchase vs sales, days of stock, VAT… | MONEY/INVENTORY/PURCHASE | Reports |
| POST | /pharmacy/assistant/ask · GET /assistant/chat · DELETE | AI business Q&A (numbers by code) | MGMT +addon:ai_business | fin_chatPush, fin_chatClear |
| POST | /pharmacy/assistant/alerts/{key}/dismiss | hide alert today | MGMT | fin_dismissAlert |
| CRUD | /pharmacy/planner/scenarios | startup planner | OWNERS | fin_savePlan, fin_deletePlan |

## Pharmacy — attendance & salary
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| POST | /pharmacy/attendance/clock-in · /clock-out | PIN / selfie | staff self | wf_clockIn, wf_clockOut |
| PUT | /pharmacy/attendance/{staff}/{date} | mark present/late/absent/leave | MGMT | wf_markDay |
| PATCH | /pharmacy/rosters/{staff} | week shift / outlet | MGMT | wf_setWeekShift, wf_setRosterOutlet |
| PUT | /pharmacy/rosters/{staff}/{date} | one-day override | MGMT | wf_setDayShift |
| POST | /pharmacy/shift-swaps · POST /{id}/decide | swap request | staff / MGMT | wf_requestSwap, wf_decideSwap |
| PUT | /pharmacy/salaries/{staff} · PUT /salary-rules | salary & rules | OWNERS/accountant | wf_setSalary, wf_setRules |
| POST | /pharmacy/salary-advances | advance | OWNERS/accountant | wf_giveAdvance |
| POST · DELETE | /pharmacy/salary-adjustments | bonus/deduction | OWNERS/accountant | wf_addSalaryAdj, wf_removeSalaryAdj |
| POST | /pharmacy/payslips | pay salary (expense + account debit) | OWNERS/accountant | wf_paySalary |

## Doctor portal
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| GET/PATCH | /doctor/profile | profile, fees, chambers, schedule | doctor | doc_updateDoctor |
| PATCH | /doctor/available-now | online now toggle | doctor | doc_setAvailableNow |
| GET | /doctor/queue?date= | appointments / serials | doctor | appointments |
| POST | /doctor/patients · PATCH /{id} | add/edit patient | doctor | doc_addPatient, doc_updatePatient |
| POST | /doctor/walk-ins | walk-in serial | doctor | doc_addWalkIn |
| POST | /doctor/appointments/{id}/mark-paid | chamber cash | doctor | doc_markPaid |
| PATCH | /appointments/{id}/status | status | doctor/booker | setAppointmentStatus |
| POST | /doctor/appointments/{id}/finish | done → consult COMPLETED | doctor | doc_finishAppointment |
| POST | /chambers/{id}/queue/call-next {by, pick?} | next serial in (or `pick` = out of turn, emergency); 30 s double-tap guard; also fired by Rx issue (auto) | doctor / assistant / chamber pharmacy | ch_callNext |
| PATCH | /chambers/{id}/days/today {status} | পৌঁছেছি / দেরি / আজ বসব না — patients told once per contact (app or SMS) | doctor / assistant / chamber pharmacy | ch_setStatus |
| POST | /admin/invoices/{id}/paid {method} | invoice paid → a partner shop's first payment creates its commission (approved, invoice = proof) | admin finance | adm_markInvoicePaid |
| POST | /admin/partner-payouts/{id}/paid {trx} | payout sent with bKash TrxID; KYC must be verified; oldest commissions → paid | admin finance | adm_payPartnerPayout |
| GET | /patient/notifications?since= | the bell: news for the family account (serial, Rx, lab), 7 days | patient | patientFeed (notes.js) |
| POST | /patient/notifications/read {until} | closing the bell marks shown items read | patient | pat_seenNotes |
| POST | /patient/family/{patient_id}/keep · /skip | someone booked on my phone → keep in family / don't ask again | patient | pat_keepInFamily · pat_skipFamilyOffer |
| GET | /desk/phone-lookup?phone= | on the app? + everyone known on that phone (family) + today's serial | desk / doctor / assistant (never public) | lib/contact.js peopleOnPhone |
| POST | /chambers/{id}/serials {phone, people[], via, pay_now, date} | one or several serials, contact + group, guards (dupe, 4 per number, seats) | desk / doctor / assistant / patient app | ch_addSerial |
| POST | /public/chambers/{id}/serials {phone, people:[{name,age}]} | no-login booking from the doctor's page; rate-limited; names matched on that phone | public | ch_addSerial (via web) |
| POST | /appointments/{id}/missed {by} | আসেননি; if inside → next called in the same change | doctor / assistant / chamber pharmacy | ch_missed |
| POST | /appointments/{id}/requeue {after: 2\|0} | came late → after the next 2 (or next, for old / emergency) | doctor / assistant / chamber pharmacy | ch_requeue |
| GET | /public/chambers/{id}/queue | live serial: now serial + every waiting serial's ETA window, pace (numbers only, no SMS) | public | LiveQueue (paceOf, etaWindow) |
| POST | /doctor/visits | start visit (video/chamber) | doctor | doc_startVisit |
| PATCH | /doctor/visits/{id} | notes, vitals, history | doctor | doc_saveVisit |
| PATCH | /doctor/visits/{id}/call-mode | video ↔ audio fallback | doctor | doc_setCallMode |
| POST | /doctor/visits/{id}/chat | message | doctor | doc_sendChat |
| POST | /doctor/reports | attach report | doctor | doc_addReport |
| POST / PATCH | /prescriptions · /{id} | save draft | physician/specialist (provider: recommendation) | saveRx |
| POST | /prescriptions/{id}/issue | issue (not provider) | physician/specialist | issueRx, doc_afterIssue |
| DELETE | /prescriptions/{id} | delete draft | author | doc_deleteRx |
| CRUD | /doctor/templates | Rx templates | doctor | doc_saveTemplate, doc_deleteTemplate |
| PUT | /doctor/layout | print layout | doctor | doc_saveLayout |
| POST | /doctor/favourites/toggle | favourites | doctor | doc_toggleFav |
| POST | /specialist-requests · /{id}/respond · /{id}/cancel · /direct | specialist route | doctor/provider | doc_createSpecialistRequest, doc_respondRequest, doc_cancelRequest, doc_directRequest |
| POST | /specialist-requests/{id}/book | book specialist (fee snapshot, payer, credit) | doctor/provider/pharmacy | doc_bookSpecialist |
| POST | /specialist-requests/{id}/review-answer | case review written answer | specialist | doc_reviewAnswer |
| POST · PATCH | /doctor/referrals · /{id} | hospital referral | doctor | doc_addReferral, doc_setReferralStatus |
| PUT | /doctor/followups/{id} | follow-up plan | doctor | doc_setFollowup |
| POST | /doctor/orders-for-patient | order medicines at connected pharmacy | doctor | doc_orderForPatient |
| POST | /doctor/pharmacy-credit/{pharmacy}/settle | settle doctor–pharmacy credit | doctor | doc_settleCredit |
| POST | /doctor/pharmacy-links | connect pharmacy | doctor | doc_connectPharmacy |
| PUT | /doctor/partners/{id} | credit booking on/off, limit, cycle | doctor | doc_setPartner |
| POST | /doctor/partners/{id}/pay | partner pays statement | partner side | doc_partnerPay |
| POST | /doctor/partners/{id}/received | doctor confirms "পেয়েছি" | doctor | doc_partnerReceived |
| GET | /doctor/partners/{id}/statement | running statement | both sides | partnerAccount |
| POST | /appointments/{id}/no-show | doctor/patient/auto no-show + refunds | doctor / system | doc_noShow |
| POST | /doctor/plan | ডাক্তার প্রো / প্রোভাইডার প্লাস | doctor | doc_setPlan |
| PATCH | /doctor/consults/{id}/state | billing state (exceptions) | doctor/admin | doc_setConsultState |
| GET · POST | /doctor/earnings · /payouts | earnings, payout request | doctor | doc_requestPayout |
| POST | /appointments | book (fee quote, case link) | patient/pharmacy/doctor | bookAppointment |

## Patient portal
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| GET/POST/PATCH | /patient/members · /{id} | family members | account holder | pat_saveMember, pat_updateProfile |
| GET | /patient/today | dose schedule | patient | — |
| POST | /patient/doses | taken / missed / snooze / skip | patient | pat_logDose, pat_skipDose |
| DELETE | /patient/doses/{key} | undo | patient | pat_undoDose |
| PUT | /patient/dose-times/{key} | own reminder time | patient | pat_setTimePref |
| CRUD | /patient/own-meds | manual meds / PRN | patient | pat_saveMyMed, pat_removeMyMed |
| POST | /patient/prn-logs | SOS dose taken | patient | pat_takePrn |
| POST | /patient/checkins | follow-up answer | patient | pat_checkin |
| POST | /patient/rx-uploads · PATCH /{id} | paper Rx upload / review | patient | pat_uploadRx, pat_reviewUpload |
| GET | /patient/prescriptions | my Rx | patient | prescriptions |
| POST | /prescriptions/{id}/access | Allow once (grant) | patient | grantRxAccess |
| POST | /patient/access-requests/{id}/resolve | allow/deny pharmacy request | patient | pat_resolveAccess |
| POST | /patient/orders | order (with Rx = consent) | patient | placeOrder |
| POST | /patient/orders/photo | prescription-photo order | patient | pat_photoOrder |
| POST | /patient/orders/{id}/confirm-quote | accept pharmacy cart | patient | pat_confirmQuote |
| POST | /patient/orders/{id}/return · (pharmacy) /resolve | return request | patient / pharmacy | pat_requestReturn, pat_resolveReturn |
| CRUD | /patient/waitlist | notify when available | patient | pat_addWait, pat_updateWait, pat_removeWait |
| POST · PATCH | /patient/refill-subscriptions · /{id} | monthly refill | patient | pat_subscribe, pat_setSub |
| POST | /patient/refill-subscriptions/{id}/run | create order now | patient/system | pat_runSub, pat_runDueSubs |
| POST · DELETE · PATCH | /patient/lab-bookings · /{id} | lab tests | patient / lab | pat_bookLab, pat_cancelLab, pat_advanceLab |
| POST | /patient/reports · /vitals · PUT /vaccines/{id} · POST /documents | health records | patient | pat_addReport, pat_addVital, pat_setVaccine, pat_addDocument |
| POST | /patient/ai-checks | save AI check result (case ai) | patient | pat_saveAiCheck, upsertCase |
| POST | /patient/cases/{id}/share | share AI case with pharmacy | patient | pat_shareCase |
| GET | /patient/payments · POST | payment history / record | patient | pat_addPayment |
| POST | /patient/credits/use | use refund credit on booking | patient | pat_useCredit |
| POST | /patient/credits/{id}/withdraw | credit → original method | patient | pat_withdrawCredit |
| PATCH | /patient/refunds/{id} | refund done (gateway webhook) | system | pat_completeRefund |
| POST | /patient/membership | Free/Plus/Care | account holder | pat_setMembership |
| PUT | /patient/consent · /notification-prefs · /reminder-prefs | settings | patient | pat_setConsent, pat_setNotif, pat_setPrefs |

## Supplier portal
See `supplier/*.md`. Endpoints: GET /supplier/dashboard; claim (GET /supplier/claim/candidates, POST /supplier/claim/otp, POST /supplier/claim — `sup_claim`); GET /supplier/demand, /demand/split; POST /supplier/requests/{id}/offers (`submitOffer`); GET/PATCH/DELETE /supplier/offers/{id}; GET /supplier/orders, POST /supplier/orders/{po}/dispatch (`dispatchPO`), /remind; POST /supplier/claims/{id}/decide (`sup_claimDecisions`); GET /supplier/returns, POST /supplier/returns/{id}/decide (`sup_decideReturn`); GET/POST /supplier/pharmacies, POST /{id}/invite (`sup_invitePharmacy`), /{id}/connect-request, PATCH /{id}/credit; GET /supplier/qr; GET /supplier/catalog, POST /catalog/companies, PATCH /catalog/{id}; GET/POST /supplier/deals (`sup_pushDeal`), POST /{id}/remind, PATCH /{id}; GET/POST /supplier/mrp-notices (`sup_publishMrp`); GET /supplier/receivables, POST /supplier/collections (`sup_recordCollection`), GET /invoices, /collections, /ledger, POST /pharmacies/{id}/remind-due, GET /statements, POST /statements/{id}/send; GET/POST/DELETE /supplier/service-areas; GET/POST/PATCH /supplier/team, GET/POST /supplier/visits (`sup_addVisit`); GET /supplier/insights, POST /insights/trial; GET/PATCH /supplier/profile, /profile/notify.

## Partner portal
See `partner/*.md`. GET /partner/dashboard; GET/POST /partner/leads (`ptn_addLead`), PATCH /{id}, POST /{id}/notes (`ptn_addNote`), POST /{id}/status (`ptn_setLeadStatus`), POST /{id}/start-trial; GET /partner/pharmacies, POST /{lead}/onboarding, /send-setup-video; GET /partner/commissions; GET/POST /partner/payouts (`ptn_requestPayout`); GET /partner/kit; GET/POST/PATCH /partner/team; GET/PATCH /partner/profile, POST /partner/kyc/{item}.

## Community
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| GET | /community/feed?tab=for_you\|follow\|area\|trending\|new | feed | member | com_posts |
| POST | /community/posts | create (screened) | member (not banned) | com_post |
| DELETE | /community/posts/{id} | delete own | author/moderator | com_deletePost |
| POST | /community/posts/{id}/react | helpful / recommend / save | member | com_react |
| POST | /community/posts/{id}/replies · PATCH /replies/{id} | reply / update answer | member | com_reply, com_updateReply |
| POST | /community/replies/{id}/helpful · /accept · /follow-ups | helpful, accepted, follow-up question | member / asker | com_replyHelpful, com_accept, com_followUp |
| POST | /community/posts/{id}/vote | poll vote | member | com_vote |
| POST | /community/posts/{id}/journey-update | journey step update | author | com_journeyUpdate |
| POST | /community/reports | report post/reply | member | com_report |
| POST | /community/recommendations | recommend doctor/pharmacy/hospital | member (verified visit tier derived) | com_recommend |
| POST | /community/groups/{id}/join | join/leave | member | com_joinGroup |
| POST · POST · PATCH | /community/blood · /{id}/offer · /{id}/status | blood requests | member | com_bloodRequest, com_bloodOffer, com_bloodStatus |
| PUT | /community/donor | donor registry | member | com_setDonor |
| POST | /community/alerts | submit local alert | member/doctor/pharmacy | com_submitAlert |
| POST · POST | /community/events · /{id}/going | events | org / member | com_addEvent, com_eventGo |
| POST | /community/articles/{id}/helpful | article helpful | member | com_articleHelpful |
| POST | /community/follows | follow post/person/topic | member | com_follow |
| POST | /community/notifications/read | read | member | com_readNotes |
| PUT | /community/privacy | show name/area/anon | member | com_setPrivacy |
| POST | /community/posts/{id}/facebook | FB share toggle | author | com_fbToggle |
| POST | /community/fake-med-reports | নকল ওষুধ report | member | cp_reportFake |
| POST | /community/dgda-check | batch code SMS check (demo) | member | cp_dgdaGenuine |
| POST | /community/circles | create Care Circle | patient/guardian | cp_createCircle |
| POST | /community/circles/{id}/invite · /members/{m}/joined · PATCH /members/{m} · DELETE /members/{m} · POST /leave | members | circle owner/members | cp_invite, cp_markJoined, cp_setRole, cp_removeMember, cp_leaveCircle |
| POST | /community/circles/{id}/messages | private chat | members | cp_sendChat |
| POST · PATCH · DELETE | /community/circles/{id}/todos | shared to-do | members | cp_addTodo, cp_toggleTodo, cp_removeTodo |
| POST · PATCH · DELETE | /community/circles/{id}/questions | "ডাক্তারকে কী জিজ্ঞেস করবো" | members | cp_addQuestion, cp_toggleAsked, cp_removeQuestion |
| PUT | /community/circles/{id}/consent | share Rx/appointments read-only | patient/guardian | cp_setConsent |
| GET | /community/demand?area= · ?as=ph | local health demand (aggregates) | member / pharmacy | cp_searches, cp_specialtyAsks |
| — | moderation endpoints | see `admin/community-moderation.md` | moderator | com_moderate, com_clearStrikes, com_reviewAlert, com_fakeStatus, cp_reviewFakeGroup, cp_setRules, cp_addBlockedWord, cp_removeBlockedWord, cp_ban, cp_unban |

## Admin
See `admin/*.md` (each lists its endpoints). Summary by action: `adm_decideVerification` → POST /admin/verifications/{id}/decide; `adm_decideSubmission` → POST /admin/submissions/{id}/decide; `adm_requestSupportAccess` → POST /admin/organizations/{id}/support-access; `adm_setSupportAccess` → POST /pharmacy/support-access/{grant}/decide; `adm_addLocation` → POST /admin/locations; `adm_resolveDuplicate` → POST /admin/duplicates/{id}/resolve; `adm_decideClaim` → POST /admin/claims/{id}/decide; `adm_grantReferral` → POST /admin/referrals/{id}/grant; `adm_mergeCategory` → POST /admin/categories/{id}/merge; `adm_approveArea` / `adm_mergeArea` → POST /admin/location-suggestions/{id}/approve|merge; `adm_protoDraft` / `adm_protoEdit` / `adm_protoStep` / `adm_protoRollback` → /admin/ai/protocols/…; `adm_topupSms` → POST /admin/sms-usage/{org}/topup; `fee_save` → PUT /admin/fees; `fee_resetQuota` → POST /admin/automation/quota-reset; `fee_logAuto` / `fee_markAuto` → internal (jobs). Generic `bizAdd/bizUpdate/bizRemove/bizSet(key)` → CRUD on the resource for that key: adm_coupons, adm_credits, adm_invoices, adm_plans, adm_addons, adm_smsUsage, adm_partners, adm_pharmacies, doctors (listed), ptn_commissions, ptn_payouts, adm_globalMedicines, adm_generics, adm_manufacturers, adm_forms, adm_units, adm_packTemplates, adm_categories, adm_mrpQueue, adm_dgdaImports, adm_zones, adm_areaSuggestions, adm_redFlags, adm_aiProviders, adm_prompts, adm_lowConfidence, adm_disputes, adm_refunds, adm_commissionRules, adm_settlements, adm_tickets, adm_announcements, adm_onboarding, adm_modules, adm_adminUsers, adm_jobs, adm_gateways, adm_backups, adm_invitations (and supplier/partner keys: sup_catalog, sup_profile, sup_deals, sup_claimDecisions, sup_insightsTrial, supplierOutletBook, supplierTeam, supplierZones, supplierRequests, statements, ptn_leads, ptn_team, ptn_profile).

## Public & webhooks
| Method | Path | Purpose | Permission |
|---|---|---|---|
| GET | /public/medicines/search · /public/nearby-stock · /public/plans · /public/pages/{role} · /locations/tree · /locations/search · /places/search | landing & forms | public, rate limited |
| GET | /public/rx-match?meds= | prescription medicines → shops with have/total/missing (open + all first) | public, rate limited |
| POST | /public/rx-read | prescription photo → medicine candidates (person confirms; photo not kept) | public, throttled, size-limited |
| GET | /public/ambulances?lat&lng | nearby ambulances: within 15 km first, available, fare; call only | public, rate limited |
| GET | /public/site | support WhatsApp / phone / hours for the site | public, cached |
| POST | /location-suggestions | new area/market typed | auth |
| POST | /files/presign · /files/{id}/complete · GET /files/{id}/url | uploads | auth |
| POST | /verifications · /support/tickets · /disputes | user-initiated | auth |
| POST | /demo/session · /demo/reset · /tour-feedback | demo tours | public (demo tenant) |
| POST | /webhooks/payments/{gateway} · /webhooks/sms/{gateway} | bKash / SSLCommerz / Nagad / SMS DLR | signed |
| GET | /r/{code} | partner referral redirect | public |


## Pharmacy — automation (pharmacy/automation.md)
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| GET / POST | /pharmacy/auto/today-order · /send | suggested order by supplier, send as POs | PURCHASE | todayOrder, createPO |
| PATCH | /pharmacy/medicines/{id}/reorder | manual level or back to auto | INVENTORY | aw_setManualReorder |
| GET / POST | /pharmacy/auto/leaks · /{key}/seen | leak watch | owner | leakAlerts, aw_seeAlert |
| POST | /pharmacy/customers/khata-scan · /khata-import | khata photo → dues | CUSTOMERS (+ai_scan) | readKhata, aw_importKhata |
| POST | /pharmacy/stock/shelf-count | soft-start opening stock | SELLERS | importOpeningStock('shelf') |
| POST | /pharmacy/pos/voice-parse | spoken text → lines | SELLERS | parseSpoken |
| PUT | /pharmacy/settings/due-reminders | due SMS rule | owner | aw_setDueAuto |
| POST | /sms/inbound | refill hold / STOP | gateway | — |

## Added 2026-11-15 (see backend/changes-2026-11-15.md)
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| GET | /pharmacy/warehouses/{id}/plan | send-to-shops + buy-from-suppliers plan (season/festival included) | BACK, inventory_manager, purchase_manager | warehousePlan |
| PATCH | /pharmacy/settings/menu | shop size + hidden menu features | OWNERS | stk_setSetting(menu) |
| PATCH | /pharmacy/settings/pos | + layout, theme, lookLock, payAction | OWNERS | stk_setSetting(pos) |
| PATCH | /me/preferences | + pos.layout, pos.theme, pos.payAction | auth | sales_setPosPrefs |
| GET | /me/access | + features{…, team}, hideLocked | auth | accessOf |
| POST | /pharmacy/sales/{id}/returns | refund computed server-side (≤ paid) | perm:return | saveSaleReturn + refundAmount |
| PATCH | /pharmacy/registers/closings/{id}/recount | count an auto-closed day later | perm:close_register | registerRecount |
| GET/POST/PATCH/DELETE | /{portal}/roles · /{portal}/roles/{id} | built-in + custom roles, permission switches | owner | rl_saveRole, rl_deleteRole, stk_setRolePerms, org_setRolePerms, adm_setRolePerms |
| GET | /permissions?portal= | permission catalog (groups, risky, locked) | auth | lib/permCatalog.js |
| GET/POST/PATCH | /admin/team | platform staff | admin super | adm_addMember, adm_updateMember |
| POST | /pharmacy/stock/import | Opening-stock file preview (.xlsx/.xls/.csv) — rows matched to shop / master, errors, warnings | changes-2026-11-15 §14 |
| POST | /pharmacy/stock/import/confirm | Save checked rows: new medicines + batches + Opening movements + WAC, one transaction | changes-2026-11-15 §14 |
| GET | /pharmacy/stock/import/template | Blank .xlsx template (Bangla + English headers) | changes-2026-11-15 §14 |
| GET | /catalog/master | Master search, server-side, `q` + `limit=50` + `exclude_in_catalog` — only where a new medicine is picked, doctor Rx, patient search | changes-2026-11-15 §15 |
| POST | /admin/master-submissions/{id}/decide | approve / merge / private / reject → written back to the shop's medicine + notification | changes-2026-11-15 §15 |

## Added 2026-11-16 (see backend/changes-2026-11-16.md §8)
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| GET/PATCH | /pharmacy/market-prefs | listed for suppliers · share sales level · who may message first | MGMT | net_setMarket, MarketPrivacy.jsx |
| GET/PATCH | /supplier/market-prefs | listed · who sees prices (all / connected / request) · who may message first | supplier owner / manager | sup_setMarketPrefs, MarketPrefs.jsx |
| POST | /supplier/connect-requests/{id}/decline | + notification to the pharmacy: reason + up to 2 similar suppliers | supplier | stk_declineConnect (demo), similarSuppliers |
| GET | /market/search?q= | + `exact_medicine_id` when q is exactly one medicine's name (the page opens its prices without a tap) | auth | exactMed |
| PATCH | /supplier/outlets/{id}/discounts | shop's standing discount: general % · per company · per medicine (§9) | supplier owner / manager (`supplier.pricing`) | bizUpdate(supplierOutletBook) via TakeOrder |
| POST | /supplier/orders | + lines list_rate, shop_pct, free_qty, cut, order_off; server reprices + floor check (MR 422 below floor) | supplier MR / office | sup_takeOrder, orderPrice.js |
| GET | /pharmacy/buy-list | + per line `rate` = PricingService::shopRate (supplier's price for THIS shop, standing discount in) and `shop_pct`; null rate when the supplier is not on the app (§9b) | PURCHASE | shopRate, BuyList.jsx |
| GET | /pharmacy/buy-list/suggestions | low stock + customers asked, minus medicines already listed / in a live card / in an open PO | PURCHASE | buySuggestions |
| POST | /pharmacy/buy-list/send-offapp | `{ supplier_id, via: whatsapp\|sms\|phone }` → off-app PO without prices, list rows removed | PURCHASE | bl_sendOffApp |
| POST | /pharmacy/purchases | + `purchase_order_id` → that off-app PO becomes received in the same transaction | PURCHASE | savePurchase + bl_markReceived |
| GET/PATCH | /pharmacy/restock · /pharmacy/restock/settings | rows (stock, rule, level, state) · supplier_view below\|always, open_network, hide_name (§11) | PURCHASE / MGMT | restockRows, rs_setSettings |
| PUT/DELETE | /pharmacy/restock/rules/{medicine} | who brings it (supplier \| open \| off) + limit (base qty, null = auto) | MGMT | rs_setRule |
| GET | /supplier/restock?tab=mine\|open | assigned signals (+ stock when the shop allows "always") · open opportunities (anonymous) | supplier ORD | Restock.jsx |
| POST | /supplier/restock/offers · /supplier/restock/market-offers | "নিয়ে আসব?" → order card (answered, shop prices) · offers on open signals | supplier ORD | rs_offer, rs_offerMarket |
| GET | /supplier/visit-list?member_id=&date= | the MR's shops of the day + lines (why stock\|asked\|habit) + due, notified, visited (changes-2026-11-16 §12) | owner/office/manager/MR (own) | routeDay, MrDay.jsx |
| POST | /supplier/visit-list/notify | `{ date, outlet_ids[] }` → app shop: order card · other: SMS "আসছি — … লাগবে?" | MR+ | mr_notify (+ rs_offer) |
| GET/PUT | /supplier/route-plans/{member} | `{ weekday: [area_ids] }` | owner/office/manager | sup_setRoute |
| PATCH | /supplier/settings | `route_auto_notice` bool (19:00 job tells tomorrow's shops) (§12b) | owner/office/manager | sup_setRouteAuto |
| GET | /pharmacy/day-book?from=&to=&account= | opening, closing, lines by type, every entry (editable flag), profit (changes-2026-11-16 §16) | MONEY | CashFlowTab + DayEntries |
| POST/PATCH/DELETE | /pharmacy/incomes · /pharmacy/expenses/{id} | hand-written income; correct / remove with a reason (audit) | MONEY (older rows: owner) | fin_addIncome, fin_editEntry |
| POST | /pharmacy/buy-list | + 409 `already_in_progress { stage, supplier_id }` when the medicine is already offered / sent / ordered (§13) | PURCHASE | bl_add guard, inProgress |
| POST | /supplier/restock/offers | + skips medicines already going on, returns `skipped[]` (§13) | supplier ORD | rs_offer guard |
| GET | /pharmacy/suppliers/{id}/visit-days | `{ days, next_in_days, mr_name }` — "কাল আসছেন" on the buy list (§12b) | PURCHASE | nextVisitToShop |
| GET | /pharmacy/books/position · /timeline · /money-path | "টাকা কোথায়": worth + proof, plain timeline, money in/out (changes-2026-11-21 §4) | pharmacy-finance | positionOf, timeline, moneyPath |
| GET | /pharmacy/books/trial-balance · /accounts/{code}/ledger | accountant door (§4) | pharmacy-finance-books | trialBalance, accountRows |
| POST | /pharmacy/finance/loans · /pharmacy/finance/assets | loan take / instalment (interest = expense), shop asset bought (§4) | OWNERS | fin_loan, fin_buyAsset |
| GET | /pharmacy/books/month/{YYYY-MM} | মাসের হিসাব: checklist, glance, profit→cash bridge, start→end, গরমিল (changes-2026-11-21 §5) | pharmacy-finance | monthReport |
| POST | /pharmacy/register-closings/{id}/explain · /pharmacy/finance/balance-checks · /pharmacy/books/months/{YYYY-MM}/close | cash-short reason, bank / bKash check, month close (§5) | OWNERS / MONEY | fin_explainShort, fin_balanceCheck, fin_closeMonth |
| POST | /pharmacy/books/opening | first-day balances once: account balances (+ new accounts), customers' / suppliers' dues, shop equipment, loans; books start = that day (changes-2026-11-22 §1) | owner | fin_setOpening |
| POST | /media | image upload (image/*, ≤ 2 MB, resized) → { url } — medicine pictures: master image_url (Admin) and a shop's photo_url (changes-2026-11-22 §4) | admin-master · pharmacy-medicines | PhotoField |
| GET/POST/PUT/PATCH | /pharmacy/money-accounts · /{id} · /{id}/toggle | owner-managed money accounts (name, method, number, counter, card, opening; off only at ৳0) — the one list for counter + pickers (changes-2026-11-21 §6) | pharmacy-settings (list: pharmacy-finance) | fin_saveAccount, fin_toggleAccount, moneyAccounts |
| DELETE | /pharmacy/money-accounts/{id} | only if never used and ৳0; else 422 (turn off) (changes-2026-11-21 §6) | OWNERS | fin_deleteAccount, accountUsed |

## Patient — medicine taking, buying, family (changes-2026-11-26 §রো১–রো৬ · patient/medicine-care-handoff.md)
| Method | Path | Purpose | Permission | Prototype |
|---|---|---|---|---|
| POST | /patient/doses/{key}/answer | taken / missed / skipped (+reason) / snoozed; late set by server | self / guardian | pat_logDose, pat_skipDose |
| POST | /patient/doses/bulk | several doses one answer ("৩টাই খেয়েছি", "হ্যাঁ, সব খেয়েছি") | self / guardian | pat_logDoses |
| DELETE | /patient/doses/{key} | undo an answer ("মনে নেই") | self / guardian | pat_undoDose |
| PUT | /patient/reminder-times | [{ medicine, day_part, time\|null }] — kept per person + medicine + part of day | self / guardian | pat_setTimePrefs |
| PUT | /patient/members/{id}/routine | meal / sleep times, on/off | self / guardian | pat_setRoutine |
| PUT | /patient/members/{id}/auto-taken | "টিক না দিলে খেয়েছি ধরে নাও" | self / guardian | pat_setAutoTaken |
| PUT | /patient/members/{id}/catchup-seen | stop asking unticked doses up to a day | self / guardian | pat_catchupSeen |
| PUT | /patient/prescriptions/{rx}/start | course start day / not_yet / null | self / guardian | pat_setRxStart |
| PUT/DELETE | /patient/medicines/{medicine}/photo | own pack photo (multipart, 300×300) | self / guardian | pat_setMedPhoto |
| GET/PUT | /patient/members/{id}/care-plan | ওষুধ কেনার ব্যবস্থা | self / guardian | pat_setCarePlan, planFor |
| POST | /patient/pharmacies | add a pharmacy not on the list (name, phone, location) | patient | pat_addShop |
| POST | /patient/care-orders | one transaction: plan + order (care_for, pay_by, total) + bKash intent | self / guardian | BuySheet (pat_setCarePlan + placeOrder + pat_addPayment) |
| POST | /orders/{id}/received · /orders/{id}/not-yet | off-app pharmacy: guardian confirms / ask again tomorrow (undo assumed) | guardian | ord_markReceived, ord_notYet |
| GET | /patient/khata | unpaid khata orders by pharmacy, month-end flag | guardian | khataBills |
| POST | /patient/khata/pay | one transaction: payment + pharmacy customer due down (due_collections) | guardian | pat_payKhata + receiveCustomerPayment |
| GET | /patient/family/today | per member: doses, days left, order on way / delivered today, receipt ask, packet, next serial | guardian | FamilyToday |
| GET | /patient/family/rx-check | older running lines left out of the newest Rx (same / unknown doctor) | guardian | oldLinesToAsk |
| POST | /patient/prescription-items/{id}/keep | "চলবে" for the newer Rx | self / guardian | pat_keepLine |
| PUT | /patient/prescription-items/{id}/carry | what was really left from the earlier Rx (base qty / null) | self / guardian | pat_setCarry |
| POST | /patient/prescription-items/{id}/snooze | "এখনো আছে" / "আছে" (days) | self / guardian | pat_snoozeRefill |
| GET | /patient/medicine-courses | courses with carry, should_be_out, plan refill | self / guardian | courseRows, carryIn, shouldBeOut |
| GET | /patient/home | home summary incl. first_day { show, steps } (lib/firstDay.js) | self | firstDayOf |
| PUT | /patient/first-day | mark a first-day step answered without doing it ("দরকার নেই") | self | pat_firstDayMark |
| POST | /supplier/shop-words | remember a shop's own word for a medicine (upsert by outlet + said_key) | supplier-orders | sup_learnWords |
| GET | /supplier/outlets/order-due-today | regular shops whose order day is today and nothing came yet | supplier-visits | orderDueToday |
| PATCH | /supplier/orders/{id}/lines | change lines of an order not sent yet (join / shop called back) | take_order | sup_editOrder |
| GET | /supplier/outlets/{id}/open-order | the outlet's order not sent yet (for "ওই অর্ডারে যোগ করুন") | take_order | TakeOrder openPo |
