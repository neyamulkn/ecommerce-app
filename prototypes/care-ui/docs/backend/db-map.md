# DB map — all tables (derived from every slice seed shape)

Conventions
- **Scope**: `G` = global (no tenant), `T` = tenant (`organization_id` NOT NULL, first column of every composite index), `T+O` = tenant + `outlet_id`, `P` = platform-admin only, `S` = supplier tenant (also `organization_id`, type supplier).
- **SD** = soft delete (`deleted_at`). `AO` = append-only (no update/delete; corrections are new rows). Everything else: normal update.
- ids: ULID PK `id`; human numbers in `number` (unique per tenant) where the prototype shows codes (INV-1043, PO-77, RX-26-8K4P72, CC-10291…).
- Money `decimal(12,2)` (or integer paisa), base-unit quantities `integer`, timestamps UTC, business dates Asia/Dhaka.
- Prototype key in the last column = where the shape came from (`slice/key`).

## 1. Identity, access, devices
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| users | phone (unique), name, lang, theme, status, last_login_at | — | G | SD | session |
| otp_codes | phone, code_hash, purpose (login/claim/rx_access/consent/payout), attempts, expires_at, used_at, ip | — | G | prune | DEMO_OTP |
| memberships | user_id, organization_id, role, status (invited/active/inactive), pos_mode (easy/fast), staff_code, salary_basic? (see wf) | users, organizations | T | SD | stk_staff, DEMO_USERS |
| membership_outlets | membership_id, outlet_id | memberships, outlets | T | — | stk_staff.outlets |
| role_permissions | organization_id, role_key, permission_key, allowed | organizations | T | — | stk_perms |
| permission_overrides | organization_id, outlet_id, at, requested_by, approver_id, role, kinds json, reason, discount_pct, cap, amount, sale_id | memberships, sales | T+O | AO | sales_overrides |
| admin_users | user_id, role (super/support/curator/finance), active, totp_secret | users | P | SD | adm_adminUsers |
| personal_access_tokens | Sanctum | users | G | — | — |
| login_events | user_id, organization_id, ip, device, result, at | users | G | AO | — |
| user_preferences | user_id, lang, theme, simple_mode, pos_prefs json (beep, vibrate, images) | users | G | — | lang, sales_posPrefs |
| devices | organization_id, outlet_id, code (C1), name, last_seen_at, last_sync_at, offline_seq_reserved_to | outlets | T+O | SD | OFFLINE_COUNTER |
| offline_sync_batches | device_id, received_at, items, ok, failed, payload_hash | devices | T | AO | sales_offQueue |

## 2. Organizations, tenancy, plans
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| organizations | type (pharmacy/supplier/partner_agency), name, owner_user_id, phone, location_id, licence_no, licence_expiry, trade_licence, tin, bin, status (trial/active/expired/suspended), verified_at, partner_id, joined_at, setup_done | users, locations, partners | G (root of T) | SD | adm_pharmacies, stk_settings.profile, sup_profile |
| outlets | organization_id, code, name, type (outlet/warehouse), address, location_id, lat, lng, hours, open24, manager_membership_id, active | organizations, locations | T | SD | stk_outlets |
| pharmacy_settings | organization_id, pos json (negativeStock, discountCapPct, cashierCapPct, defaultCustomer, roundTo, shortcuts, holdLimit), invoice json (printer, header, footer, showGeneric, qr), tax json (vatEnabled, vatPct, inclusive, showOnInvoice), inventory json (fefo, expiryAlertDays, batchMandatory, blockExpiredSale, reorderAuto, shortExpiryMonths), payments json (Cash, bKash, Nagad, Card, Bank, Due), notify json, backup json | organizations | T | — | stk_settings |
| network_profiles | organization_id, outlet_id, sharing (none/availability/approximate/quantity), delivery, delivery_charge, public, auto_share_connected, publish_public (manual/auto), digest_time, urgent_instant | outlets | T+O | — | net_settings, networkPharmacies |
| plans | audience, key, name, price, limits json (outlets, staff, skus), features json, active | — | P | — | adm_plans, PLANS, PLAN_NAMES |
| addons | key, name, price, unit (month/SMS/message), active | — | P | — | adm_addons, ADDONS |
| subscriptions | subscriber_type (organization/doctor/patient), subscriber_id, plan_key, status, trial_ends_at, renews_at, cancelled_at | plans | G/P | — | stk_plan, doc_plans, pat_membership |
| subscription_addons | subscription_id, addon_key, on, since | subscriptions, addons | P | — | stk_addons, session.addons |
| organization_usage_monthly | organization_id, month, invoices, skus, ai_scans, outlets, staff | organizations | P | — | adm_pharmacies.usage |
| support_access_grants | organization_id, admin_user_id, hours, reason, status, requested_at, granted_at, until | organizations, admin_users | P | AO-ish | adm_pharmacies.supportAccess |
| sequences | organization_id, key (INV/PUR/PO/CC/…), next_value | organizations | T | — | nextId |

## 3. Global master data
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| global_medicines | brand, name_bn, aliases json, generic_id, strength, form_id, company_id, category_id, mrp_base, pack_template_id, rx, controlled, dgda_reg_no, dgda, status, merged_into_id, search_text, phonetic_key, image_url (2026-11-22) | generics, manufacturers, dosage_forms, categories, pack_templates | G | SD | adm_globalMedicines, doc_catalog |
| generics | name, name_bn, class, controlled | — | G | SD | adm_generics |
| manufacturers | name, short, products_count | — | G | SD | adm_manufacturers |
| dosage_forms | name | — | G | — | adm_forms |
| units | name, kind (pack/base), scope (global/tenant), organization_id (tenant custom), status (Private/Pending/Mapped), mapped_to_id | organizations | G / T | SD | adm_units, sales_customUnits |
| pack_templates | name, levels json [{unit, base}] | — | G | — | adm_packTemplates |
| categories | name, name_bn, parent_id, rx_default, controlled, active, merged_into_id, suggested_by_org_id, pending, image_url (2026-11-22) | organizations | G | SD | adm_categories |
| master_submissions | organization_id, type (medicine/unit/category), payload json, duplicate_of_id, status, decision (approve/merge/private/reject), merge_with_id, note, decided_by, decided_at | organizations, global_medicines | G (from T) | — | adm_submissions, sales_masterSubmissions, adm_submissionDecisions |
| mrp_changes | global_medicine_id, old_mrp, new_mrp, source, source_ref, effective_on, status (pending/published/rejected), published_by | global_medicines | G | AO | adm_mrpQueue |
| dgda_imports | file_id, rows, added, changed, status (review/applied/failed), applied_at, by | files | P | — | adm_dgdaImports |
| locations | parent_id, type (division/district/upazila/area), name, name_bn, aliases json, is_market, lat, lng, path | — | G | SD | adm_locations |
| location_suggestions | name, type, parent_id, parent_path, suggested_by_type/id, label, count, similar_location_id, status, final_name, merged_into_id, decided_by | locations | G | — | adm_areaSuggestions |
| zones | name; pivot zone_locations | locations | P | — | adm_zones |
| name_dictionaries | kind (brand/generic/area), latin, bangla, aliases | — | G | — | BRAND_BN, GENERIC_BN, AREA_BN, BRAND_ALIASES |
| places | kind (hospital/clinic/lab/diagnostic), name_en, name_bn, area, area_bn, aliases, phone, er_text, lat, lng, location_id | locations | G | SD | pc_hospitals, com_hospitals |

## 4. Pharmacy catalog & stock (tenant)
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| medicines | organization_id, global_medicine_id, brand, name_bn, aliases, generic, generic_bn, strength, form, company, category, mrp, cost (WAC), max_disc, rack, reorder, rx, controlled, pos_unit, sell_units json, catalog_only, photo_url (shop's own picture, 2026-11-22) | global_medicines | T | SD | medicines (data.js) |
| medicine_packs | medicine_id, unit, base (per level), level | medicines | T | — | medicines.pack |
| medicine_pack_versions | medicine_id, v, pack json, note, at | medicines | T | AO | sales_packVersions |
| barcodes | organization_id, code, medicine_id, unit, source (pack/label/linked), linked_by, at | medicines | T | — | barcodes, sales_barcodeLinks, stk_barcodeLinks |
| racks | organization_id, outlet_id, code (A-01, X-01 (Locked), Z-01 (Fridge)) | outlets | T+O | — | stk_extraRacks, medicines.rack |
| price_changes | organization_id, at, company, scope, note, changes json [{medicine_id, old, new}], by | — | T | AO | sales_priceHistory, applyPriceUpdate |
| price_update_suggestions | organization_id, medicine_id, source (mrp_change/supplier), mrp_change_id, new_mrp, status | mrp_changes | T | — | net_applySupplierMrp |
| batches | organization_id, outlet_id, medicine_id, batch, expiry, qty (base), cost (per base), received_ref, status (sellable/quarantine) | medicines, outlets | T+O | — | batches |
| stock_movements | organization_id, outlet_id, medicine_id, batch_id, qty (+/-), type (Sale/Purchase/Goods Receive/Opening/Adjustment/Transfer In/Out/Void/Return/Purchase Return/Expiry Claim/Quarantine/Release/Destroy/Doctor order/P2P), ref_type, ref_id, reason, by, at | batches | T+O | AO | movements, stk_movementHistory |
| stock_adjustments | organization_id, outlet_id, medicine_id, batch_id, base_qty, reason (Physical Count/Damage/Lost/Correction/Expired/Opening/Owner use), unit_cost (2026-11-22), note, by, at | batches | T+O | AO | stk_adjustments |
| stock_counts | organization_id, outlet_id, rack, status (open/posted/cancelled), started_by, posted_at | outlets | T+O | — | stk_counts |
| stock_count_lines | count_id, medicine_id, expected, counted, diff | stock_counts | T | — | stk_setCountLine |
| quarantine_items | organization_id, outlet_id, medicine_id, batch_id, base_qty, reason, ref, status (held/supplier/disposed/released), at | batches | T+O | — | sales_quarantine |
| destruction_register | organization_id, medicine_id, batch, expiry, base_qty, value, method, witness, ref (quarantine id), at | quarantine_items | T | AO | stk_destruction |
| short_expiry_alerts | organization_id, source (purchase/grn), ref, medicine_id, batch, expiry, days, reason, by, at | — | T | AO | stk_shortExpiry |
| sell_first_pushes | organization_id, medicine_id, batch_id, expiry, disc_pct, active | batches | T | — | stk_sellFirst |
| stock_transfers | organization_id, number, from_outlet_id, to_outlet_id, status (draft/approved/dispatched/received/cancelled), note | outlets | T | — | stk_transfers |
| stock_transfer_lines | transfer_id, medicine_id, unit, qty, batch_id | — | T | — | stk_transfers.lines |
| stock_transfer_logs | transfer_id, at, text, by | — | T | AO | stk_transfers.log |
| outlet_stock_summary | organization_id, outlet_id, medicine_id, qty, last_sold_at | — | T+O | (materialised) | stk_outletStock, stk_lastSold |
| stock_alerts | organization_id, outlet_id, invoice_id, medicine_id, short_qty, status (open/done), done_by, done_at | sales | T+O | — | sales_stockAlerts |
| liquidation_listings | organization_id, medicine_id, batch_id, base_qty, disc_pct, rate, valid_till, status (listed/sold/withdrawn) | batches | T | — | stk_liquidations |
| liquidation_inquiries | listing_id, from_org_id, area, base_qty, status, at | organizations | T (both) | — | stk_liquidations.inquiries |

## 5. Sales, counter, customers (tenant)
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| customers | organization_id, name, phone, due, credit_limit, since, patient_id (optional link), group_ids | patients | T | SD | customers |
| customer_terms | organization_id, customer_id, discount_pct | customers | T | — | sales_customerTerms |
| sales | organization_id, outlet_id, number (INV-…/C1-OFF-…), at, customer_id, cashier_id, role, register_session_id, items, total, paid, due, method (Cash/bKash/Nagad/Card/Due/Split), profit, rx_id, case_id, note, source (online/offline), device_id, client_uuid, pending_sync, synced_at, voided_at, void_by, void_reason | customers, memberships, prescriptions, care_cases | T+O | void (no SD) | sales |
| sale_lines | sale_id, medicine_id, unit, qty, base_qty, price, discount, line_total, cost (WAC snapshot), cost_amount (2026-11-22: Σ batch cost of what left, FEFO), batch_allocations json | sales, medicines | T | AO | sales.lines, sales_seedLines |
| sale_services | sale_id, label, amount, appointment_id | appointments | T | AO | sales.services (doctor visit fee) |
| sale_payments | sale_id, method, amount, ref | sales | T | AO | split payments |
| held_sales | organization_id, outlet_id, token (#104), cashier_id, customer_id, discount, lines json, total, note, at | — | T+O | delete on resume | sales_held |
| sales_returns | organization_id, outlet_id, sale_id, customer_id, lines json [{medicine_id, base_qty, amount, batch}], reason, condition (sellable/damaged), refund_method, amount, by, at | sales | T+O | AO | sales_returns |
| sale_voids | organization_id, sale_id, reason, by, amount, at | sales | T | AO | sales_voids |
| register_sessions | organization_id, outlet_id, opened_by, opened_at, opening_cash, closed_by, closed_at, status | outlets | T+O | — | register |
| cash_entries | register_session_id, type (in/out), amount, reason, by, at | register_sessions | T+O | AO | sales_cashEntries |
| day_closings | organization_id, outlet_id, date, register_session_id, opening_cash, cash_sales, bkash, nagad, card, due, expenses, cash_in, cash_out, expected, counted, diff, invoices, closed_by | register_sessions | T+O | AO | sales_closings |
| quotations | organization_id, number (QT-…), customer_id, name, phone, source (phone/whatsapp/counter), lines json, discount_pct, total, valid_till, note, status (draft/sent/converted/expired), sale_id | customers | T | SD | sales_quotes |
| refill_reminders | organization_id, sale_id, customer_id, name, phone, medicine_id, days_supply, remind_on, status (scheduled/sent/off), sent_at | sales | T | — | sales_refills, pc_reminders |
| dispensing_register | organization_id, outlet_id, at, sale_id, medicine_id, qty, unit, base_qty, patient_name, patient_phone, prescriber, prescriber_reg, rx_ref, rx_id, controlled, pharmacist_id, voided | sales, prescriptions | T+O | AO | reg_dispensing, DEMO_DISPENSING |
| opening_imports | → `imports` (§17) | | | | sales_imports |
| loyalty_settings | organization_id, per_taka (100), points (1), point_value (1), min_redeem | — | T | — | wf_loyalty |
| loyalty_points_opening | organization_id, customer_id, points | customers | T | — | wf_pointsOpening |
| loyalty_redemptions | organization_id, customer_id, points, value, code, status (issued/used/cancelled), by, at | customers | T | — | wf_redemptions |
| customer_groups | organization_id, name, note, discount_pct; pivot customer_group_members | customers | T | SD | wf_groups |
| customer_greetings_sent | organization_id, customer_id, kind, year, at | customers | T | AO | wf_greeted |

## 6. Purchasing, pharmacy-side suppliers & requests (tenant)
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| suppliers | organization_id, name, phone, companies json, status (local/invited/requested/connected), preferred, due, last_purchase_on, eta_text, same_day, central_supplier_org_id | organizations (supplier) | T | SD | suppliers, stk_addSupplier |
| supplier_terms | organization_id, supplier_id, credit_limit, terms_days | suppliers | T | — | stk_supplierTerms |
| supplier_deals_received | organization_id, supplier_id, medicine_id, unit, rate, note, valid_till, source_deal_id | supplier_deals | T | — | stk_supplierTerms.deals |
| purchase_schemes | organization_id, supplier_id, medicine_id, unit, buy_qty, free_qty, note, valid_till | suppliers | T | — | stk_schemes |
| purchases | organization_id, outlet_id, number (PUR-…), supplier_id, invoice_no, total, paid, po_id, at, by | suppliers, purchase_orders | T+O | AO | purchases, stk_pastPurchases |
| purchase_lines | purchase_id, medicine_id, unit, qty, base_qty, free_base_qty, rate, cost_per_base, batch, expiry, accepted | purchases | T | AO | purchases.lines |
| purchase_returns | organization_id, supplier_id, purchase_id, medicine_id, batch_id, base_qty, value, reason, status, supplier_decision | suppliers, purchases | T | AO | stk_purchaseReturns |
| expiry_claims | organization_id, supplier_id, medicine_id, batch, base_qty, value, status (submitted/accepted/rejected), credit, note, decided_at | suppliers | T | — | stk_claims |
| return_challans | organization_id, number (CHL-…), supplier_id, basis (mrp/cost/landing), landing_pct, total, status (sent/claimed/credited/rejected), credit, note | suppliers | T | — | stk_challans |
| return_challan_lines | challan_id, medicine_id, batch, expiry, base_qty, kind (expired/breakage/near_expiry), rate, value, quarantine_item_id | — | T | — | stk_challans.lines |
| account_movements (supplier/customer payments) | → finance §8 `account_transactions` | | | | stk_payments |
| medicine_requests | organization_id, outlet_id, number (RQ-…), medicine_id (nullable), name, qty, unit, reason (out_of_stock/low_stock/unknown), need_type (waiting/today/normal), customer, phone, urgent, status (requested/planned/ordered/received/cancelled/unable/sourced_elsewhere), demand_events json, at | medicines | T+O | — | requests, net_recordDemand |
| request_decisions | organization_id, request_id, action, detail, at | medicine_requests | T | AO | stk_requestLog |
| supplier_connect_requests | organization_id, platform_supplier_org_id, status (pending/connected), supplier_id | organizations | T | — | stk_connectRequests, stk_platformSuppliers |
| supplier_requests | pharmacy_org_id, outlet_id, number (SRQ-…), at, visibility (private/selected/zone), urgent, need_type, alt_pref, hide_identity, public_after_hours, status | organizations | T (shared read) | — | supplierRequests |
| supplier_request_lines / supplier_request_targets | request_id, medicine_id, unit, qty / request_id, supplier_org_id | — | T | — | |
| supplier_offers | request_id, supplier_org_id, rate, unit, line_rates json, line_brands json, substitute, eta, note, status | supplier_requests | S | — | offers |
| purchase_orders | pharmacy_org_id, outlet_id, supplier_org_id, number (PO-…), status (ordered/dispatched/received/cancelled), from_request_id, dispatched_at, received_at | organizations | T (shared with S) | — | purchaseOrders |
| purchase_order_lines | po_id, medicine_id, unit, qty, rate, batch, expiry, dispatched_qty, accepted_qty | — | T | — | |
| trade_statements | supplier_org_id, pharmacy_org_id, month, opening, purchases, payments, returns, closing, sent_at, pharmacy_status (pending/confirmed/disputed), pharmacy_note | organizations | T+S shared | — | statements, stk_statementResults |

## 7. Supplier tenant
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| supplier_profiles | organization_id, code, owner, phone, address, licence, trade_licence, licence_expiry, companies json, min_order, credit, delivery_days, notify json, claimed_at | organizations | S | — | sup_profile |
| supplier_relationship_candidates | supplier_org_id, saved_as, pharmacy_org_id, area, purchases, phone_match, linked | organizations | S | — | sup_relationships |
| supplier_pharmacy_links | supplier_org_id, pharmacy_org_id (null = unclaimed), name, phone, location_id, status (unclaimed/invited/on_platform/requested/connected), outstanding, credit_limit, credit_days, credit_hold, last_order_at, last_visit_at, invited_at, territory_member_id | organizations | S | SD | supplierOutletBook |
| supplier_catalog_items | supplier_org_id, global_medicine_id, unit, rate, min_qty, available | global_medicines | S | — | sup_catalog |
| supplier_invoices | supplier_org_id, link_id, number (SI-…), po_id, amount, paid, at, due_on, status | links, purchase_orders | S | AO | sup_invoices |
| supplier_collections | supplier_org_id, link_id, number (COL-…), amount, method, by_member_id, at, pharmacy_confirmed_at, status | links | S | AO | sup_collections |
| credit_notes | supplier_org_id, link_id, number (CN-S…), ref_type, ref_id, amount, kind, at | links | S (shared) | AO | sup_creditNotes |
| supplier_returns | supplier_org_id, link_id, kind (return/expiry/breakage), medicine_id, batch, qty, value, note, status, credit, reason, decided_at, pharmacy_ref | links | S | — | sup_returns, sup_returnDecisions |
| supplier_claims | supplier_org_id, po_line_id, short_qty, value, status (open/credited/disputed) | purchase_order_lines | S | — | sup_claimDecisions |
| supplier_deals / supplier_deal_targets | supplier_org_id, title, global_medicine_id, kind, buy_qty, free_qty, discount_pct, unit, valid_till, status, views, orders / deal_id, link_id, viewed_at | — | S | — | sup_deals |
| supplier_mrp_notices | supplier_org_id, global_medicine_id, old_mrp, new_mrp, effective_on, note, notified, status, mrp_change_id | mrp_changes | S | AO | sup_mrpFeed |
| supplier_team_members | supplier_org_id, membership_id, name, phone, role, territory, active | memberships | S | SD | supplierTeam |
| supplier_visits | supplier_org_id, member_id, link_id, at, note, order_text, lat, lng | — | S | AO | sup_visits |
| supplier_service_areas | supplier_org_id, location_id | locations | S | — | supplierZones |
| trade_ledger_entries | supplier_org_id, pharmacy_org_id/link_id, at, kind (invoice/collection/credit_note/opening/adjust), ref, dr, cr, balance_after | — | S+T shared | AO | (ledger tab) |
| demand_split_daily | supplier_org_id, medicine_id, date, exact, generic, won_exact, won_generic | — | S | — | sup_demandSplit |
| demand_zone_daily | location_id, medicine_id, date, requests, lost_demand, searches | — | P (aggregate) | — | sup_demandZones, cp_searches |
| supplier_insight_subscriptions | supplier_org_id, trial_started_at, trial_ends_at, active | — | S | — | sup_insightsTrial |

## 8. Finance (tenant)
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| accounts | organization_id, code (cash/bank/bkash/nagad), name, type (cash/bank/mfs), balance | — | T | SD | stk_accounts |
| account_transactions | organization_id, outlet_id, account_id, dir (in/out), party_type (customer/supplier/expense/doctor/other), party_id, amount, method, ref, note, at, by | accounts | T+O | AO | stk_payments, stk_recordPayment |
| owner_transactions | organization_id, type (transfer/drawing/capital), from_account_id, to_account_id, amount, note, by, at | accounts | T | AO | fin_transactions |
| expense_categories | organization_id (null = default), name, kind | — | T | SD | (chat 16 list) |
| expenses | organization_id, outlet_id, at, head, category, amount, account_id, note, receipt_file_id, added_by, role, status (approved/pending/rejected), recurring_id, source (manual/salary/recurring), staff_id, payslip_id | accounts, files | T+O | SD | expenses, fin_addExpense |
| recurring_expenses | organization_id, outlet_id, head, category, amount, account_id, day, mode (auto/confirm), active, last_posted_month | — | T | SD | fin_recurring |
| finance_settings | organization_id, charges json {bKash, Nagad, Card, Rocket %}, approval_limit | — | T | — | fin_settings |
| supplier_rate_book | organization_id, medicine_id, supplier_id, unit, rate, at | — | T | AO | fin_rateBook |
| ai_business_chats | organization_id, user_id, at, role (user/ai), text, answer json (numbers + source) | — | T | AO | fin_chat |
| finance_alert_dismissals | organization_id, user_id, alert_key, date | — | T | — | fin_dismissed |
| planner_scenarios | organization_id, name, inputs json, at | — | T | SD | fin_plans |
| owner_summary_log | organization_id, at, channel, to, text | — | T | AO | ses_summaryLog |

## 9. Workforce (tenant)
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| shift_rosters | organization_id, membership_id, outlet_id, week json [Sun..Sat: morning/evening/off] | memberships | T+O | — | wf_roster |
| shift_overrides | organization_id, membership_id, date, shift | — | T | — | wf_shiftOverride |
| attendance | organization_id, membership_id, outlet_id, date, shift, in_at, out_at, late_min, status (present/late/absent/leave), method (pin/selfie/manager), note | memberships | T+O | — | wf_attendance |
| shift_swaps | organization_id, membership_id, date, with_membership_id, reason, status | — | T | — | wf_swaps |
| salaries | organization_id, membership_id, basic, allowance, method | — | T | — | wf_salary |
| salary_rules | organization_id, grace_min, late_penalty, per_day_base | — | T | — | wf_rules |
| salary_advances | organization_id, membership_id, amount, recovered, method, note, at | — | T | AO | wf_advances |
| salary_adjustments | organization_id, membership_id, month, kind (bonus/deduction), amount, note | — | T | SD | wf_salaryAdj |
| payslips | organization_id, membership_id, month, basic, allowance, bonus, absent_days, absent_deduct, late_deduct, other_deduct, earned, advance, net, method, account_id, expense_id, by | expenses | T | AO | wf_payslips |
| staff_stats_daily | organization_id, membership_id, date, sales, discounts, voids, returns | — | T | (derived) | stk_staff.sales/discounts/voids/returns |
| help_progress | user_id, organization_id, topic_id, done_at | — | T | — | wf_helpDone |
| courses / course_lessons / course_progress | course key, lessons, quiz / membership_id, course_id, done json, score, last_score | — | G / T | — | pc_courses, pc_learning |
| lx_courses / lx_lessons / lx_quiz_questions | kind, price, demo_lessons, audiences json, status, partner_id / course_id, idx, media / q, options, ok_index | — | G | SD | learning/LX_COURSES, QUIZ |
| lx_enrollments | user_id, course_id, paid, method, done, score, cert_at, cert_code unique | lx_courses | user | — | learning/lx_enroll |
| lx_assignments | organization_id, course_id, membership_id, by | lx_courses | T | — | learning/lx_assign |
| lx_partner_apps | name, phone, role, reg_no, topic, status, reason, decided_by | — | P | — | learning/lx_apps |

## 10. Clinical core (global)
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| patients | user_id (account holder), name, phone, age/dob, sex, weight, allergies json, chronic json, pregnant, member_code, guardian_id, relation, walk_in | users | G | SD | patients |
| doctors | user_id, type (physician/specialist/provider), name, degrees, bmdc (null for provider), verified, listed, specialty, languages, experience, rating, reviews, slot_min, max_per_day, available_now, next_available | users | G | SD | doctors |
| doctor_chambers | doctor_id, name, address, pharmacy_org_id, days_text, time_text, online | doctors | G | SD | doctors.chambers |
| doctor_schedules | doctor_id, weekday, ranges json | doctors | G | — | doctors.weekly |
| doctor_fees | doctor_id, chamber, video, audio, review, followup, free_window_days | doctors | G | — | doctors.fees |
| appointments | number (AP-…), doctor_id, patient_id, mode (chamber/video/audio/review/assisted), chamber_id, at, serial, status (confirmed/waiting/in/done/cancelled), fee, paid, paid_by, paid_via, payment_method, pay_account, booker_type, booker_id, booked_by (pharmacy org), join (shop/link), case_id, referred_by, credit_used, auto_cancel, no_show (doctor/patient/auto), cancel_reason, booking_fee json (snapshot), fee_settings_version, called_at, called_by (live serial §19 of changes-2026-11-16), requeue_at, line_key (late comer's place: after the next 2), missed_at, contact_id (app account told), contact_phone, group_id (booked together), via +web (§20) | doctors, patients, care_cases | G | — | appointments |
| consultations (visits) | appointment_id, doctor_id, patient_id, at, status, complaint, history, vitals json, attachments, notes, chat json, rx_id, case_id, mode, assist (pharmacy/provider), call_mode | appointments | G | — | doc_visits |
| consults (billing) | number (CN-…), appointment_id, doctor_id, patient_id, kind, fee, channel (platform/cash), paid_by, method, state (AWAITING_PAYMENT/PAID/IN_PROGRESS/COMPLETED/SETTLEMENT_PENDING/SETTLED/PATIENT_NO_SHOW/DOCTOR_NO_SHOW/CANCELLED/REFUNDED), refund_state, refund_to, platform_rate, commission, case_id, note | appointments | G | — | doc_consults |
| prescriptions | number (RX-26-…), code (6 chars), patient_id, doctor_id, assisted_by_doctor_id, status (draft/issued/dispensed), kind (prescription/recommendation), complaint, hpi, past_history, drug_history, family_history, oe, diagnosis, vitals json, tests json, advice, diet, referral, follow_up_days, refill, case_id, appointment_id, issued_at, dispensed_by_org_id, dispensed_at | patients, doctors | G | SD (draft only) | prescriptions |
| prescription_items | rx_id, medicine_ref (global id / catalog id), name, dose, dose_qty, per_day, timing, days, route, qty, unit, override, schedule json, prn, instruction | prescriptions | G | — | prescriptions.items |
| rx_access_grants | rx_id, grantee_org_id, via (otp/qr/code/case/order), once, ref, at, expires_at, revoked_at | prescriptions, organizations | G | AO | prescriptions.access, grantRxAccess |
| followups | rx_id, patient_id, doctor_id, due_on, method (ai/message), status (scheduled/answered), ask json, answer, priority, report | prescriptions | G | — | followups |
| care_cases / care_case_events / care_case_shares / care_case_attachments / care_assessments | see `cross/care-case.md`, `cross/ai-care-engine.md` | patients, doctors, organizations | G | events AO | careCases |
| specialist_requests / specialist_responses | case_id, from_doctor_id, specialty, modes, within, budget_min, budget_max, status / request_id, doctor_id, when, fee, mode, chosen | care_cases | G | — | specialistRequests, doc_createSpecialistRequest |
| doctor_templates | doctor_id, name, diagnosis, items json, tests, advice, follow_up_days | doctors | G | SD | doc_templates |
| doctor_layouts | doctor_id, paper, header, sub, chamber, footer, accent, show_qr, show_logo | doctors | G | — | doc_layouts |
| doctor_favourites | doctor_id, kind (complaint/oe/advice/diet/tests), text | doctors | G | SD | doc_favs |
| doctor_patients (relationship) | doctor_id, patient_id, first_seen, last_seen, walk_in | — | G | — | doc_addPatient |
| clinical_reports | patient_id, name, result, file_id, at, by (doctor/patient/lab) | patients | G | SD | doc_reports, pat_reports |
| referrals | doctor_id, patient_id, type (hospital/emergency/second_opinion), to_text, place_id, reason, summary, status (sent/accepted/done), at | patients | G | — | doc_referrals |
| doctor_partners | doctor_id, partner_type (pharmacy/provider/doctor), partner_id, verified, connected, credit, limit, cycle (weekly/monthly), since, note, prepay_notice_at | doctors | G | — | doc_partners |
| doctor_account_rows | doctor_id, partner_id, at, kind (consult/payment/refund), appointment_id, patient_id, mode, amount, method, status (sent/received), note | doctor_partners | G | AO | doc_accountRows |
| doctor_payouts | doctor_id, amount, method, account (masked), status (requested/paid), at | doctors | G | AO | doc_payouts |
| doctor_pharmacy_links | doctor_id, pharmacy_org_id, status (pending/connected), direction, preferred, chamber_id, credit_limit, since, note, external json | doctors, organizations | G/T | — | pc_doctorLinks, doc_connections, pc_setDoctorLink |
| doctor_orders | pharmacy_org_id, doctor_id, number (DO-…), status (pending/supplied), lines json, amount, note | — | T | — | pc_doctorOrders, doc_orderForPatient |
| doctor_pharmacy_ledger | pharmacy_org_id, doctor_id, at, text, amount (+ owed to pharmacy / − paid), type (order/rent/settlement), ref | — | T | AO | pc_doctorCredit, doc_credit, stk_doctorCredit |
| consult_bills | pharmacy_org_id, doctor_id, patient_name, case_id, fee, status (unpaid/paid), recover (free/bill), at, paid_at | — | T | — | pc_consultBills |
| care_settings / care_fee_waivers | organization_id, service_fee_on, service_fee, service_fee_when / case_id, reason, by | — | T | — / AO | pc_careSettings, pcWaiveCareFee |
| rx_scans | organization_id, at, patient_label, source (camera/upload), status (sent/discarded), file_id, lines json [{raw, medicine_id, confidence, qty, unit, state}] | files | T | — | pc_scans |
| doctor_no_show_warnings | doctor_id, count_30d, warned_at | doctors | P | AO | adm_noShowWarned |

## 11. Patient app (global, patient-owned)
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| dose_logs | patient_id, dose_key (rx|item|HH:MM|date), status (taken/missed/snoozed/skipped), at, until | patients | G | AO | pat_doseLog |
| reminder_time_prefs | patient_id, item_key, time | — | G | — | pat_timePrefs |
| patient_checkins | patient_id, rx_id, answer, priority, at | — | G | AO | pat_checkins |
| rx_uploads | patient_id, doctor_name, date, note, source, review, file_id, at | files | G | SD | pat_uploads |
| rx_access_requests | rx_id, pharmacy_org_id, at, status | — | G | — | pat_accessRequests |
| medicine_waitlist | patient_id, medicine_id, pharmacy_org_id, qty, unit, notify, status, at | — | G | — | pat_waitlist |
| patient_reminder_prefs | patient_id (account), app, sms, whatsapp, caregiver, refill_days_before | — | G | — | pat_reminderPrefs |
| vitals | patient_id, kind, value, at | — | G | SD | pat_vitals |
| vaccines | patient_id, vaccine, dose, date, status | — | G | — | pat_vaccines |
| patient_documents | patient_id, title, kind, file_id, at | files | G | SD | pat_documents |
| ai_checks | patient_id, case_id, result json, at | care_cases | G | AO | pat_aiChecks |
| patient_payments | patient_id, ref_type, ref_id, amount, method (bKash/Card/COD/Nagad), status, at | — | G | AO | pat_payments |
| patient_credits | patient_id, amount, source (refund), ref, origin json {method, account}, note, status (available/used/withdrawn), used_for, expires_at, reminded_at | appointments | G | AO-ish | pat_credits |
| patient_refunds | patient_id, amount, method, account (masked), status (processing/done), ref, for, at, done_at | — | G | AO | pat_refunds |
| patient_consents | patient_id, key (share_with_pharmacy, research, …), value, at | — | G | AO | pat_consent |
| patient_notification_prefs | patient_id, flags json | — | G | — | pat_notif |
| patient_own_meds | patient_id, medicine_id, name, dose, times json, days, start, prn, max_per_day, min_gap_h, note, active | — | G | SD | pat_myMeds |
| prn_logs | patient_id, ref, name, at | — | G | AO | pat_prnLog |
| refill_subscriptions | patient_id, rx_id, pharmacy_org_id, every_days, next_date, delivery, payment, status (active/paused/cancelled) | prescriptions | G | — | pat_subs |
| lab_bookings | patient_id, lab_place_id, tests json, home, address, date, slot, total, payment, status, report_id | places | G | — | pat_labBookings |

## 12. Online orders & pharmacy network
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| orders | number (ORD-…), patient_id, for_patient_id, pharmacy_org_id, outlet_id, rx_id, kind (normal/photo/subscription), status (photo_review/quote/new/accepted/preparing/ready/out_for_delivery/delivered/cancelled/rejected), delivery (home/pickup), address, payment (COD/bKash/Card), delivery_charge, total, sale_id, subscription_id, reject_reason, at | patients, organizations | G↔T (patient + pharmacy) | — | orders |
| order_lines | order_id, medicine_id, unit, qty, price | — | — | — | orders.lines |
| order_returns | order_id, status (requested/approved/refunded/rejected), lines json, reason, refund_to, at | orders | — | — | orders.return |
| delivery_settings | organization_id, areas json, charge, free_above, min_order, hours, auto_accept, pickup, cod, bkash | — | T | — | pc_delivery |
| p2p_transfers | number (P2P-…), from_org_id, to_org_id, medicine_id, qty, unit, type (credit/borrow/sale), status (pending/accepted/delivered/received/return_pending/settled), amount, at | organizations | T (both) | — | p2p, pcRequestP2P… |
| demand_events | organization_id, request_id, medicine_id, need_type, customer, phone, outcome, at | medicine_requests | T | AO | net_recordDemand |
| network_review_log | organization_id, item, decision, at | — | T | AO | net_reviewLog |
| search_events | query_norm, area/location_id, found, source (landing/patient/community), at | — | G (anonymous) | AO | cp_searches |

## 13. Platform billing, fees, marketplace
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| fee_settings | version, commission_pct, fee_patient, fee_pharmacy, fee_referrer, pharmacy_free_quota, prices json, refund_* , launch_on, launch_until, created_by | — | P | AO (versions) | adm_fees |
| fee_setting_changes | at, actor_id, changes json | — | P | AO | adm_feeLog |
| booking_fee_usages | organization_id, month, used | organizations | P | — | fee_usage |
| automation_logs | at, kind (cancel/credit/overdue/noshow/quota), text, ref | — | P | AO | adm_autoLog |
| saas_invoices | organization_id, number (SINV-…), period, lines json, amount, coupon_id, credit_applied, status, method, txn_ref, due_on, paid_at | organizations | P | AO-ish | adm_invoices |
| coupons / coupon_redemptions | code, discount_type, value, months, audience, uses, limit, expires_on, active / coupon_id, organization_id, invoice_id | — | P | — | adm_coupons |
| saas_credits | organization_id, amount, reason, source, applied_invoice_id, by, at | — | P | AO | adm_credits |
| payments | payable_type, payable_id, gateway, amount, status, gateway_ref, payload json, at | — | G | AO | pat_payments, invoices |
| commission_rules | scope, rate, base, payer, active | — | P | — | adm_commissionRules |
| settlements / settlement_items | payee_type, payee_id, number (STL-…), period_start, period_end, gross, commission, refunds, net, method, status, txn_ref / settlement_id, consult_id/order_id, amount | — | P | AO | adm_settlements |
| disputes | number (DS-…), type, ref_type, ref_id, party_a, party_b, issue, amount, status, resolution, resolved_by | — | P | — | adm_disputes |
| refunds | number (RFD-…), ref_type, ref_id, patient_id, amount, method, account, reason, status, gateway_ref | — | P/G | AO | adm_refunds, pat_refunds |
| sms_wallets / sms_topups | organization_id, balance, purchased, used, failed, gateway_id, masking, sender_id, low_at / qty, rate, amount, invoice_id | — | P | — / AO | adm_smsUsage |
| gateways | kind, name, detail, on, mode, priority, credentials | — | P | — | adm_gateways |

## 14. Growth & partners
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| growth_leads | kind, name, phone, area, mentions, areas, purchases, added_by_count, last_activity_at, score, status, source, consent, dnc | — | P | — | adm_unclaimedSuppliers, adm_unclaimedPharmacies |
| org_claims / claim_links | kind, organization_id, phone, matched, otp_verified, status / claim_id, tenant_record_type, tenant_record_id | — | P | — | adm_claims |
| duplicate_candidates | kind, a_ref, b_ref, reason, status | — | P | — | adm_duplicates |
| invitations | from_org_id, to_name, to_phone, to_kind, channel, status, at | — | P | AO | adm_invitations |
| referrals | referrer_org_id, referred_org_id, stage, qualified, reward, granted, granted_at | — | P | — | adm_referrals |
| partners | user_id, code, name, phone, territory, bkash_number, joined_at, target, kyc_status, status, referral_code | users | P | SD | adm_partners, ptn_profile |
| partner_kyc_items | partner_id, item (nid/photo/bkash/agreement), file_id, status, verified_by | — | P | — | ptn_profile.kyc |
| partner_territories | partner_id, location_id | — | P | — | ptn_profile.territory |
| partner_agents | partner_id, user_id, name, phone, area, active | — | P | SD | ptn_team |
| partner_leads / partner_lead_notes | partner_id, agent_id, kind, name, owner, phone, location_id, status (discovered/contacted/demo/trial/paid), next_visit_on, paid_at, organization_id, onboarding json / lead_id, at, text | — | P | — / AO | ptn_leads |
| partner_commissions | partner_id, lead_id, organization_id, plan, amount, kind (base/renewal_bonus), status (pending/approved/paid/reversed) | — | P | AO-ish | ptn_commissions |
| partner_payouts | partner_id, amount, method, to, status, txn_ref | — | P | AO | ptn_payouts |
| marketing_materials / referral_visits | kind, title, file_id, audience / code, at, ip_hash, converted_org_id | — | P | — | MarketingKit |

## 15. AI
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| safety_rules | text, action, level, on | — | P | SD | adm_redFlags |
| triage_protocols / triage_protocol_versions | name, area, owner / protocol_id, v, status, rules json, note, author_id, reviewer_id, review_comment, submitted_at, published_at, retired_at | — | P | versions AO after publish | adm_triageProtocols |
| ai_providers | name, use, model, on, primary, credentials | — | P | — | adm_aiProviders |
| ai_prompts / ai_prompt_versions | name, owner / prompt_id, version, body | — | P | AO | adm_prompts |
| ai_calls | tenant_type, tenant_id, feature, provider, model, tokens_in, tokens_out, cost, latency_ms, ok, at | — | P | AO | adm_aiUsage |
| ai_low_confidence | tenant, kind, text, confidence, file_id, status, correction | — | P | — | adm_lowConfidence |

## 16. Community
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| community_members | key (pt:/doc:/ph:/sup:/par:/u:), user_id, display_name, area, badge, since | users | G | SD | com_users, com_me |
| community_reputation | member_key, base_points, strikes, warnings json, suspended | — | G | — | com_rep |
| community_posts | type (question/doctor_rec/pharmacy_rec/med_avail/discussion/experience/hospital_review/awareness/doctor_answer/poll/journey/need_support/fake_med), author_key, anon, group_id, area, title, body, tags json, status (live/pending/removed), doctor_id, pharmacy_org_id, place_id, rating, dept, medicine_id, qty, unit, strength, form, need_by, flags json, correction, fb json, poll json, journey json, support_kind, at | — | G | SD | com_posts |
| community_replies | post_id, author_key, body, at, accepted, source (community/facebook), reply_to_id, updated_at, history json | posts | G | SD | posts.replies |
| community_reply_followups | reply_id, author_key, body, at | — | G | SD | Reply.followUps |
| community_reactions | target_type (post/reply/article), target_id, member_key, kind (helpful/recommend/saved) | — | G | — | helpful/recommend/saved arrays |
| community_poll_votes | post_id, option_id, member_key | — | G | — | post.poll.votes |
| community_groups / group_members | kind (condition/local), name, en, emoji, desc, base / group_id, member_key | — | G | — | com_groups |
| community_recommendations | target (doc:/ph:/hos:), by_key, area, text, at | — | G | SD | com_recs |
| blood_requests / blood_offers / blood_donors | group, bags, hospital, area, need_by, reason, contact (masked), author_key, status / request_id, member_key / member_key, name, group, area, last_donated, available | — | G | — | com_blood, com_donors |
| community_alerts | area, title, body, level, source, status, by_key, reviewed_by, fake_key | — | G | — | com_alerts |
| community_events / event_rsvps | title, org, org_key, area, date, time, kind, free, seats / event_id, member_key | — | G | — | com_events |
| community_articles | title, summary, body json, tags, reviewed_by_doctor_id, reviewed_at, read_min | doctors | G | SD | com_articles |
| community_reports / moderation_decisions / community_bans / community_rules | see `admin/community-moderation.md` | — | G/P | AO | com_reports, cp_bans, cp_rules |
| community_follows | member_key, kind (post/person/topic), target | — | G | — | com_follows |
| community_privacy | member_key, show (name/area/anon) | — | G | — | com_privacy |
| community_notifications | to_key, post_id, text, at, read | — | G | — | com_notes |
| social_pages | member_key, provider (facebook), page_name, token (encrypted) | — | G | — | com_fbPages |
| care_circles / care_circle_members / care_circle_messages / care_circle_todos / care_circle_questions / care_circle_consents | name, emoji, patient_id, owner_key / circle_id, member_key, name, phone (masked), role (patient/carer/family), status (joined/invited) / circle_id, by_key, text, at / text, kind, due, done / text, asked / rx, appts, at, by | patients | G (members only) | messages AO | cp_circles |
| fake_med_reports | medicine_id, medicine_text, batch, area, pharmacy_name_private, problem, file_id, reporter_key, status, alert_id | — | G | — | cp_fakeMeds, post.fake |
| dgda_genuine_batches | batch_code, medicine_id, verified_at | — | G | — | cp_dgdaGenuine |
| community_pulse_daily | date, area, metric, value | — | P | — | cp_pulse, cp_specialtyAsks |

## 17. System, notifications, files, support
| Table | Key columns | FKs | Scope | SD/AO | Prototype |
|---|---|---|---|---|---|
| notifications | notifiable, organization_id, type, data json, read_at | — | T/G | prune | ses_notifRead, bell |
| sms_messages | organization_id, outlet_id, to_name, phone, kind, text, ref_type, ref_id, gateway_id, segments, status, queued_at, sent_at, error | — | T/P | AO | sales_smsLog |
| scheduled_messages | organization_id, kind, recipient, remind_on, status, ref | — | T | — | sales_refills, follow-up SMS |
| notification_prefs | owner_type, owner_id, flags json, owner_time | — | T/G | — | stk_settings.notify, sup_profile.notify |
| audit_logs | scope, organization_id, outlet_id, actor_type, actor_id, actor_label, action, detail, target_type, target_id, target_label, before, after, ip, ua, at | — | T/P | AO | stk_audit, adm_audit |
| files / file_links | owner_type, owner_id, kind, disk, path, mime, size, sha256, status / file_id, linkable_type, linkable_id, role | — | T/G | SD | (uploads) |
| imports / import_rows | organization_id, kind, file_id, rows, added, changed, failed, value, status / import_id, row_no, data, errors, action | files | T/P | — | sales_imports, adm_dgdaImports |
| feature_flags | key, name, type, on, rollout json | — | P | — | adm_modules |
| queue_health | name, pending, failed, rate, health, checked_at | — | P | — | adm_jobs |
| backups | at, size, type, status, location | — | P | AO | adm_backups |
| support_tickets / support_messages | organization_id, number (TK-…), subject, priority, status, assigned_to, sla_due_at / ticket_id, author, text, file_ids | — | P | — / AO | adm_tickets |
| announcements / announcement_reads | title, body, audience json, status, published_at / announcement_id, user_id | — | P | — | adm_announcements |
| onboarding_checklists | organization_id, owner_admin_id, tasks json, completed_at | — | P | — | adm_onboarding, ptn_leads.onboarding |
| verification_requests / verification_documents | kind, subject_type, subject_id, reference, status, reason / request_id, file_id | — | P | — | adm_verifications |
| revenue_snapshots | month, mrr, tenants, churn, ai_cost, addon_revenue, fee_revenue | — | P | AO | adm_revenueSeries |
| onboarding_drafts | organization_id, step, data json, finished_at | — | T | — | ses_setup |
| demo_tenants / tour_feedback | seed_version, reset_at / tour_id, rating, text | — | P | — | tour |

## Relations at a glance
- organizations 1–n outlets, memberships, medicines, batches, sales, purchases, suppliers, customers, accounts, expenses …
- users 1–n memberships; users 1–1 patients (account holder) / doctors / partners / admin_users.
- medicines n–1 global_medicines; batches n–1 medicines; stock_movements n–1 batches.
- sales 1–n sale_lines, sale_services, sale_payments; sales n–1 customers; sales n–1 prescriptions / care_cases (optional).
- prescriptions 1–n prescription_items, rx_access_grants; prescriptions n–1 doctors, patients, care_cases, appointments.
- care_cases 1–n care_case_events, care_assessments, care_case_shares, appointments, specialist_requests.
- supplier_requests 1–n supplier_offers → purchase_orders → purchases (via receive).
- supplier_pharmacy_links ↔ pharmacy `suppliers` (via central_supplier_org_id) ↔ trade_ledger_entries / trade_statements.

## Added 2026-11-15
- `pharmacy_settings.pos`: + layout, theme, lookLock, payAction · `pharmacy_settings.menu`: { size, hidden[] }
- `user_preferences.pos`: + layout, theme, payAction (nullable = shop default)
- `purchase_orders`: + outlet_id (warehouse POs), source (`warehouse_plan` …)
- `sales_returns`: by_user_id (was a name)
- `register_closings`: + uncounted, closed_by_system, recounted_by_user_id, recounted_at · `registers`: + auto · `pharmacy_settings.pos`: + closeTime, countRequired · `owner_summary_log` (outlet_id, date)
- `roles` (+ organization_id, portal, base_role, is_custom) · `permissions` (name `<portal>.<key>`, module, risky, locked) · `role_has_permissions` · `admin_team` (or users with admin membership)
- `stock_imports` (id, organization_id, outlet_id, file_name, source excel|manual, rows, new_meds, value, created_by, created_at) — changes-2026-11-15 §14. `master_medicines.pack` json (box/strip/piece counts) — needed to convert a shop's "box" correctly.
- `drug_monographs` (per generic: group, uses[], how, side_effects[], serious[], avoid[], caution[], pregnancy, child, food, storage, reviewed_by, reviewed_at) — changes-2026-11-15 §16. `pharmacy_medicines.custom_fields` json + `info` json (shop's own facts until Admin reviews).

## Added 2026-11-16
- `pharmacy_market_prefs` (organization_id PK/unique, listed_for_suppliers bool default true, share_sales_level bool default true, first_message enum all|connected default all, updated_by, updated_at) — T — changes-2026-11-16 §8 — `net_settings.market` (`net_setMarket`).
- `supplier_market_prefs` (organization_id unique, listed bool default true, price_visibility enum all|connected|request default all, first_message enum all|connected default all, updated_by, updated_at) — S — `sup_marketPrefs` (`sup_setMarketPrefs`). Replaces the demo `TERMS.prices` in `marketData.js`.
- `connect_requests`: decided_at + reason already listed in §3; pharmacy notification rows reference it (type connect_accepted | connect_declined).
- `supplier_outlets` + discount_pct · `supplier_outlet_company_discounts` (supplier_outlet_id, company_id, pct) · `supplier_outlet_medicine_prices` (supplier_outlet_id, medicine_id, pct) — S — changes-2026-11-16 §9 — `supplierOutletBook[].discountPct / discountByCompany / medPct`. `purchase_order_lines` + list_rate, shop_pct, free_qty, cut.
- `purchase_orders` + off_app bool default false, sent_via enum(whatsapp|sms|phone) nullable, purchase_id fk → purchases nullable (off-app order closed by the memo entry); `purchase_order_lines.rate` nullable while off_app — changes-2026-11-16 §9b — `bl_sendOffApp`, `bl_markReceived`.
- `pharmacy_restock_settings` (organization_id, supplier_view below|always, open_network, hide_name) · `pharmacy_restock_rules` (organization_id, medicine_id, supplier_id?, mode supplier|open|off, min_base_qty?) · `restock_signals` (organization_id, medicine_id, supplier_id?, level, stock_base, min_base, need_qty, need_unit, status open|offered|ordered|closed) · `restock_market_offers` (signal_id, supplier_id, deal_id) · `order_deals` + from_restock bool — T / S — changes-2026-11-16 §11 — `rs_settings`, `rs_rules`, `rs_market`, `rs_marketOffers`.
- `supplier_route_plans` (member_id, weekday, area_id) · `supplier_outlets` + next_visit_date · `supplier_past_memos` (supplier_outlet_id, at, lines json) · `supplier_outlet_habits` (derived: usual_gap_days, last_at, last_qty, last_unit) · `mr_visit_notices` (supplier_outlet_id, date, via, lines json) — S — changes-2026-11-16 §12 — `sup_routePlan`, `sup_pastMemos`, `mr_notices`.
- `pharmacy_restock_settings.supplier_view` enum none|below|always · `order_deals` + basis enum(stock|history) nullable · `mr_visit_notices` + auto bool · `supplier_settings` + route_auto_notice bool default true — T / S — changes-2026-11-16 §12b — `rs_settings.see`, `dl_deals[].basis`, `sup_routeAuto`.
- `shop_incomes` (organization_id, outlet_id, at, category, head, amount, account_id, created_by, status, cancel_reason) · `money_entry_edits` (kind income|expense, entry_id, from_json, to_json, reason, by, at) — T — changes-2026-11-16 §16 — `fin_incomes`, `fin_edits`.
- `pharmacy_open_needs` (pharmacy_id, medicine_id UNIQUE, stage list|card|order, supplier_id, by shop|supplier, ref_type, ref_id, updated_at) — T — changes-2026-11-16 §13 — derived in the prototype by `inProgress(st)`; one restock per medicine, whoever starts it.

## Added 2026-11-17
- `users` + member_code (NK + 8 digits), area_id, since — one row per phone — changes-2026-11-17 §17 — `acc_accounts`.
- `user_portal_roles` (user_id, portal enum patient|doctor|rural|pharmacy|supplier|lab|partner, community_key, org_type, org_id, plan, status active|checking|suspended, created_at; UNIQUE user_id+portal) — `acc_accounts[].roles`.
- `community_profiles` (user_id UNIQUE, name, area_id, privacy) · `community_pages` (id, kind doctor|rural|pharmacy|supplier|lab, name, area_id, owner_user_id, sub, bmdc, verified, verified_at) — community module — `com_users` / `com_pages`; made in the same transaction as the role.
- `doctor_type` enum mbbs|dental|rural on `user_portal_roles` + `community_pages`, `registration_no`, `prescriptions.paper_kind` prescription|advice — changes-2026-11-17 §17 (doctor types) — `DOCTOR_TYPES`. (Homeo / Unani + `medicine_master.system`: later phase, not now.)
- `ai_conversations` (portal, actor, patient_id, topic, title, status, level, specialty, care_case_id, since) · `ai_messages` (role, text, card/actions/chips JSON, model, tokens) · `ai_memory_summaries` · `care_cases.ai_conversation_id` — changes-2026-11-17 §18c — `ai_sessions`.
- `pick_list_items` (list_key e.g. rx.cc|rx.pattern|rx.days, value, sort, active, updated_by) · `user_pick_items` (user_id, list_key, value, created_at; UNIQUE user_id+list_key+value) · `pick_item_decisions` (list_key, value, decision added|rejected, decided_by, decided_at) — every dropdown / chip list on the site, Admin → ড্রপডাউন তালিকা — changes-2026-11-17 §18d (11) — `pick_lists` / `pick_custom` / `pick_decisions` (replaces rx_lists / doc_rxCustom / rx_suggestions).

## Added 2026-11-21
- `books` (owner_type pharmacy|supplier|platform, owner_id, template, start_date, locked_until, opening_done_at — changes-2026-11-22 §1) · `ledger_accounts` (book_id, code, name_bn, group, contra, is_money, money_account_id, party_type) · `journal_entries` (book_id, outlet_id, type, title, entry_date, source_type/source_id, idempotency_key, reversal_of — immutable) · `journal_lines` (entry_id, ledger_account_id, debit, credit, party_type, party_id) · `ledger_daily_balances` (read model) — changes-2026-11-21 §4 — prototype src/lib/ledger/core.js + F_ledger.js. `finance_transactions.type` += loan_in|loan_pay|asset (+ lender, name, category).
- `balance_checks` (money_account_id, app_balance, actual_balance, diff, reason) · `book_month_closings` (book_id, month, closed_by, closed_at, summary JSON) · `register_closings.explained_kind/explained_category` · `finance_transactions.type` += adjust — changes-2026-11-21 §5 — `fin_checks`, `fin_books.closed`, `sales_closings[].explainedAs`.
- `money_accounts` += method (Cash|bKash|Nagad|Rocket|Upay|Bank), number, active, counter, card, is_system — one list for the counter and every picker; `stk_settings.payments` keeps only Due — changes-2026-11-21 §6.

## Patient medicine care (changes-2026-11-26 §রো১–রো৬)
- `dose_logs` += `late` bool, `reason` (skipped) — "assumed" is never stored (computed from `patient_reminder_settings`) — pat_doseLog.
- `patient_reminder_times` (patient_id, medicine_id / medicine_name, day_part enum(morning,noon,evening,night), remind_at) unique (patient, medicine, day_part) · `patient_routines` (patient_id, enabled, breakfast, lunch, dinner, sleep, asked_at) · `patient_reminder_settings` (patient_id, auto_taken_since date null, catchup_seen_until date null) — T — pat_timePrefs, pat_reminderPrefs.
- `prescription_patient_starts` (prescription_id, patient_id, started_on date null, not_yet bool) — pat_rxStarts.
- `patient_medicine_photos` (patient_account_id, medicine_id null, medicine_name null, media_id) — pat_medPhotos.
- `patient_care_plans` (patient_id, guardian_user_id, pharmacy_id, location_id/area, address, buy enum(ask,auto), pay enum(me,member,khata), auto_asked, last_order_at) — pat_carePlans.
- `orders` += care_for_patient_id, pay_by, auto, total (estimate), ask_after, received_by enum(shop,guardian,assumed), khata_paid_at — orders.
- `network_pharmacies` += added_by_user_id (patient-added, connected 0, sharing none) — networkPharmacies.
- `prescription_item_keep` (prescription_item_id, newer_prescription_id, kept_at, by_user) — pat_rxKeep · `patient_course_carry` (prescription_item_id, base_qty, set_by, set_at) — pat_carry.
- `supplier_shop_words` (supplier_id, outlet_id, said, said_key, medicine_id, created_by, updated_at; unique supplier+outlet+said_key) — sup_shopWords · `purchase_orders` += source enum(app,msg,phone,self) — util.orderSource.
- `supplier_outlets` += next_expected_on, order_weekday (nightly rhythm) — orderDueToday.
- `purchase_orders` += deliver_on date null (next route day) — mrRoute.nextRouteDay · `purchase_order_edits` (po_id, before_lines json, by_user, at) — sup_editOrder edits[].
