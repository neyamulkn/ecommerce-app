# Domain events → listeners → notifications

Rules: events are dispatched **after commit** (`ShouldDispatchAfterCommit`); listeners that do I/O are queued; every listener is idempotent. "Bell" = in-app notification; "SMS" honours tenant credit, preferences and quiet hours (see `cross/notifications-sms.md`). Audit rows for the event itself are written inside the Service transaction, not by listeners.

## Auth, tenancy, staff
| Event | Fired by | Listeners → effect | Notifications |
|---|---|---|---|
| UserLoggedIn | AuthService | LogLoginEvent | — |
| OrganizationRegistered | register-owner / partner trial | CreateTrialSubscription, AttributePartnerReferral, CreateOnboardingChecklist | SMS welcome to owner |
| OnboardingCompleted | OnboardingService | TickOnboarding(catalog, stock, staff, printer), RequestVerification | bell admin onboarding |
| StaffInvited | StaffService | SendInviteSms | SMS to staff "লগইন করুন" |
| MembershipUpdated / RolePermissionChanged | StaffService / PermissionService | BustAccessCache | — |
| OutletCreated | OutletService | CreateNetworkProfile | — |
| PlanChanged / AddonToggled | SubscriptionService | BustAccessCache, AddInvoiceLine | bell owner |
| OrganizationSuspended / Reactivated | Admin | RevokeWriteAccess | SMS owner |
| SupportAccessRequested / Granted / Expired | Admin / owner / job | — | bell + SMS owner (requested); bell admin (granted) |
| VerificationRequested / VerificationDecided | tenant / admin | SetVerifiedFlag, UpdateCommunityBadge | bell admin (requested); SMS applicant (decided, with reason) |

## Sales & counter
| Event | Fired by | Listeners → effect | Notifications |
|---|---|---|---|
| RegisterOpened / RegisterClosed | RegisterService | (closed) BuildDayClosing, OwnerSummaryCandidate | bell owner if diff ≠ 0 ("দিনশেষে গরমিল ৳…") |
| SaleCompleted | SaleService | SaleSideEffectsJob: ReceiptSms (opt), LoyaltyPoints, RefillReminders (opt), StaffStats, MarkRxDispensed, CareCaseSold (`pcCaseSold`), LowStockCheck, TickOnboarding(firstSale), PartnerOnboarding(firstSale), DemandFulfilled | SMS receipt (opt); bell low stock |
| SaleVoided | SaleService | ReverseLoyalty, ReverseDue, MarkDispensingVoided, StaffStats | bell owner (void over ৳X) |
| SaleReturned | ReturnService | Quarantine(damaged), RefundRecorded, LoyaltyAdjust | — |
| PermissionOverrideUsed | OverrideService | — | bell owner (discount above cap / below cost / credit over limit) |
| OfflineSaleSynced | OfflineSyncService | same as SaleCompleted (+ queued SMS flush) | — |
| OfflineOversellDetected | OfflineSyncService | CreateStockAlert | bell owner "স্টক মেলান — <medicine>" (red) |
| CustomerDuePaid | CustomerService | — | SMS receipt to customer (opt) |
| QuoteSent / QuoteConverted | QuoteService | — | SMS quote to customer |

## Stock, catalog, purchase
| Event | Fired by | Listeners → effect | Notifications |
|---|---|---|---|
| StockReceived (Purchase / GoodsReceived / Opening / P2P / Transfer In) | Purchase/PO/Onboarding/P2P/Transfer services | ApplyWac (inline), CloseLostDemandRequests, WaitlistAvailabilityJob, NotifyReservedCustomers | SMS waiting customers ("ওষুধ এসেছে") |
| GoodsReceived | POService::receive | SupplierClaimForShortLines, CompleteSupplierRequest | bell supplier "ফার্মেসি মাল বুঝে নিয়েছে" (+ short) |
| ShortExpiryAccepted | PurchaseService | — | bell owner (reason) |
| StockAdjusted | StockService | — | bell owner if value > ৳X |
| StockCountPosted | StockCountService | ResolveStockAlerts | bell owner (গরমিল summary) |
| BatchQuarantined / Released / Destroyed | StockService | DestructionRegister (destroyed) | — |
| TransferStepped | TransferService | — | bell to receiving outlet manager ("ট্রান্সফার এসেছে — মাল বুঝে নিন") |
| LowStockReached / OutOfStock | LowStockCheck | — | bell (amber/red) |
| BatchExpiringSoon | ExpiryAlertJob | SuggestSellFirst | bell + owner summary line |
| MedicineSubmitted | CatalogService (private medicine/unit) | CreateMasterSubmission | bell admin curator |
| MasterSubmissionDecided | Admin | LinkTenantMedicine / KeepPrivate | bell pharmacy (reason on reject) |
| PriceUpdateApplied | PriceService | RecomputeSearchIndex (if names) | — |
| MedicineRequestRecorded | RequestService (`net_recordDemand`) | AggregateDemand, RouteByNeed (waiting → nearby; today → suppliers instantly; normal → digest) | bell purchase manager |

## Supplier trade
| Event | Fired by | Listeners → effect | Notifications |
|---|---|---|---|
| SupplierRequestCreated | pharmacy | urgent → NotifyTargetsNow; normal → DigestQueue | push/SMS suppliers (urgent) |
| OfferSubmitted / OfferWithdrawn | supplier | RecalcRequestStatus | bell pharmacy "N টা সাপ্লায়ার অফার" |
| OfferAccepted | pharmacy | CreatePO, CloseOtherOffers, MarkRequestsOrdered | bell winning supplier; bell others "অন্য সাপ্লায়ার বাছাই হয়েছে" |
| PurchaseOrderDispatched | supplier | DraftSupplierInvoice | bell + SMS pharmacy "মাল বুঝে নিন" |
| SupplierReturnDecided / ClaimCredited | supplier | PostCreditNote (ledger both sides), UpdatePharmacyClaim | bell pharmacy |
| SupplierCollectionRecorded | supplier | AwaitPharmacyConfirm | bell pharmacy "সাপ্লায়ার ৳… জমা লিখেছে — ঠিক আছে?" |
| StatementSent / StatementAnswered | supplier / pharmacy | — | bell other side |
| SupplierConnected | pharmacy accept / QR | MirrorTerms, LinkLocalSupplier | bell both |
| SupplierClaimed | supplier OTP claim | ApplyClaimLinksJob, ApproveOrgClaim | bell linked pharmacies "আপনার সাপ্লায়ার এখন প্ল্যাটফর্মে" |
| DealPushed | supplier | DealFanOutJob | bell + SMS selected pharmacies |
| MrpNoticePublished | supplier | CreateAdminMrpChange | bell connected pharmacies; bell admin curator |

## Care, doctor, patient
| Event | Fired by | Listeners → effect | Notifications |
|---|---|---|---|
| CareCaseOpened | pharmacy/provider/patient | Timeline | — |
| CareAssessed | CareEngine | CareSummaryJob (non-red), Timeline, LowConfidenceCheck | red → SMS/print referral info (patient) |
| CareCaseShared | patient / pharmacy (code/OTP) | Timeline, ShareRow | bell pharmacy |
| ConsultBooked | booking service | ChargeQuota, CreateConsult (AWAITING_PAYMENT/PAID), CaseToDoctor, AppointmentReminders | SMS patient (time, join link); bell doctor "নতুন বুকিং"; bell pharmacy (assisted) |
| ConsultPaid | payment webhook / counter / bKash link | ConsultState PAID, CaseFromPaymentPending | bell doctor "শুরু করতে পারবেন" |
| ConsultStarted / ConsultCompleted | doctor | ConsultState IN_PROGRESS / COMPLETED, SettlementCandidate | — |
| ConsultNoShow (doctor/patient/auto) | doctor / AutoCancel job | RefundToSourceOrCredit, ReturnQuota, PartnerAccountRefund, CaseBack | SMS booker with refund text; admin warning (threshold) |
| RxIssued | issueRx | GrantCaseRxAccess (with consent), CaseRxReady, CreateFollowups, SendRxCode | SMS patient "Rx Code …"; bell booking pharmacy "Rx এসেছে — <patient>" |
| RxAccessGranted | patient Allow once / order / case | — | bell pharmacy "Rx অ্যাক্সেস পেয়েছেন — <code>" |
| RxDispensed | SaleCompleted with rx | CaseDispensed, DoctorSeesDispensed ("ওষুধ কিনল কিনা জানুন") | bell doctor (optional) |
| CareFollowUpReplied | patient reply / pharmacist | close / to doctor / referral | bell pharmacy; red → call/SMS hospital advice |
| SpecialistRequestCreated / Responded / Booked | provider/doctor | NotifyMatchingSpecialists / Requester | bell specialists; bell requester |
| ReferralSent | doctor | — | SMS patient (hospital, reason) |
| DoctorPartnerSettingChanged | doctor | — | bell partner (credit on/off, limit) |
| PartnerPaymentSent / Received | partner / doctor | AccountRows status | bell other side |
| PayoutRequested / PayoutPaid | doctor / partner / admin | — | bell admin Finance / SMS payee |
| OrderPlaced | patient | GrantRxAccessViaOrder | bell + sound pharmacy "নতুন অনলাইন অর্ডার" |
| OrderStatusChanged | pharmacy | — | SMS/push patient (accepted, ready, out for delivery, delivered, rejected with reason) |
| OrderReturnRequested / Resolved | patient / pharmacy | Refund | bell pharmacy / SMS patient |
| PhotoOrderQuoted | pharmacy | — | push/SMS patient "কার্ট তৈরি — নিশ্চিত করুন" |
| RefundCompleted | gateway / Finance | CreditOrSource | SMS patient |
| PatientCreditExpiring | job | — | SMS patient |
| LabBookingStatusChanged | lab/admin | AttachReport | SMS patient |
| RefillSubscriptionDue | job | CreateOrder | push patient + bell pharmacy |

## Finance & workforce
| Event | Fired by | Listeners → effect | Notifications |
|---|---|---|---|
| ExpenseSubmitted (pending) | staff | — | bell owner/accountant "অনুমোদন দরকার" |
| ExpenseDecided | owner/accountant | PostAccountDebit (approved) | bell submitter |
| RecurringExpenseDue (confirm mode) | job | ConfirmQueue | bell accountant |
| SalaryPaid | WorkforceService | CreateExpense(Salary), AccountDebit, Payslip PDF | SMS staff (optional) |
| ShiftSwapRequested / Decided | staff / manager | Roster override | bell manager / staff |
| AttendanceMarked (late/absent) | clock-in / job | SalaryDeductionCandidate | bell manager (late) |

## Platform, billing, growth, AI, community
| Event | Fired by | Listeners → effect | Notifications |
|---|---|---|---|
| FeeSettingsChanged / PlanPriceChanged | Admin | BustFeeCache; (price) NotifySubscribers | bell/SMS subscribers 7 days ahead (price) |
| SaasInvoiceCreated / Paid / Overdue | billing | RenewSubscription (paid), CommissionForConversionJob (first paid), Suspend (overdue policy) | SMS owner (created with pay link, overdue) |
| SmsTopupCompleted | billing | WalletCredit | bell owner |
| ReferralQualified / Granted | listener / Finance | SaasCredit | bell referrer |
| LeadStatusChanged (trial/paid) | partner | CreateOrUpdateOrganization, Commission | bell admin (new trial) |
| PartnerCommissionApproved | Finance | — | bell partner |
| ProtocolPublished / RolledBack | Admin AI | BustProtocolCache | bell clinical team |
| AiProviderToggled | Admin | CircuitState | — |
| DisputeOpened / Resolved | user / Support | RefundIfAny | bell Support / SMS parties |
| SettlementPaid | Finance | — | bell/SMS doctor or pharmacy |
| AnnouncementPublished | Support | FanOutAnnouncementJob | bell audience (+SMS optional) |
| CommunityPostCreated | community | Screen (sync), NotifyFollowers, MedAvailabilityLiveAnswer | bell followers |
| CommunityReplyCreated / AnswerUpdated | community | NotifyPostFollowers, AskerNotify | bell ("Dr. … উত্তর আপডেট করেছেন") |
| CommunityReported | community | AutoHideReportedPostJob, FakeMedClusterJob | bell moderators |
| ModerationDecided | moderator | Strikes/Ban, Correction | bell author (warn/remove reason) |
| CommunityAlertApproved | moderator | — | bell members in area (+ SMS high level, optional) |
| BloodRequestCreated | member | MatchDonors (group + area) | push/SMS matched donors (consented) |
| CareCircleInvited | member | — | SMS invitee |

## Patient medicine care (changes-2026-11-26 §রো১–রো৬)
| Event | Fired by | Listeners → effect | Notifications |
|---|---|---|---|
| CareOrderPlaced | CareOrderService (tap or job) | NotifyPharmacy (app) / OffAppConfirmCall (support queue) | guardian in-app (free) |
| OrderReceived | guardian / job (assumed) / pharmacy | CloseCareOrder, CourseCoverage | guardian in-app |
| KhataPaid | KhataService | ReducePharmacyCustomerDue (due_collections) | pharmacy bell |
| PrescriptionIssued | doctor / paper verified | PauseAutoOrders (patient), BuildRxCheck (older lines left out) | guardian in-app "চলবে?" |
