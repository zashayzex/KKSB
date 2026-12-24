/* ==========================================================================
   KipKul Staff PWA — app.js
   Phase 2: Login + Attendance & Monthly OT Claim + Claims (petty cash and
   personal expense claims, receipt folder) + Leave (HR records leave and
   handles balance / Unpaid).
   Plain JavaScript, no libraries.
   ========================================================================== */

'use strict';

/* --------------------------------------------------------------------------
   1. CONFIGURATION
   Paste your Google Apps Script Web app URL (ending in /exec) below.
   Full steps are in SETUP.md.
   -------------------------------------------------------------------------- */
const API_URL = 'https://script.google.com/macros/s/AKfycbw0I6Qz-rtkCoI1_8eUFxQF4SSmDhfEsdrX5JUTU--xOWT1ma5pIt5SwV872J5YlPMauQ/exec';
const PHASE_LABEL = 'Phase 2 · OT Claim, Claims & Leave';
const TIME_ZONE = 'Asia/Kuala_Lumpur';
const TOKEN_KEY = 'kipkul_token';
const LANG_KEY = 'kipkul_lang';
const MAX_RECEIPT_BYTES = 2 * 1024 * 1024; // 2 MB after browser compression
const RECEIPT_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const JOB_SITE_OPTIONS = ['Kota Bharu', 'Selangor']; // tick options on the Clock In / Clock Out sheet

/* --------------------------------------------------------------------------
   2. TRANSLATIONS (English + Bahasa Melayu)
   -------------------------------------------------------------------------- */
const I18N = {
  en: {
    navHome: 'Home', navAttendance: 'Attendance', navClaims: 'Claims', navLeave: 'Leave',
    refresh: 'Refresh', settings: 'Settings', loading: 'Loading…', retry: 'Try again', loadErrorTitle: 'Could not load',
    cancel: 'Cancel', close: 'Close', save: 'Save', saving: 'Saving…', loggingOut: 'Logging out…', confirm: 'Confirm',
    back: 'Back', edit: 'Edit', delete: 'Delete', remove: 'Remove', view: 'View', add: 'Add',
    roleStaff: 'Staff', roleManager: 'Manager', roleAdmin: 'Admin',
    unitHr: 'hr', unitMin: 'min', unitHours: 'hrs',
    monthLabel: 'Month', monthPrev: 'Previous month', monthNext: 'Next month',
    serverBusy: 'Saving…',

    loginTagline: 'Mechanical · Electrical · HVAC',
    loginTitle: 'Staff sign in',
    loginSubtitle: 'Use your Staff ID and PIN to continue.',
    configWarning: 'The API link is not set. Follow SETUP.md and paste your Apps Script Web app URL into app.js.',
    staffId: 'Staff ID', staffIdPlaceholder: 'e.g. S001', pin: 'PIN', pinPlaceholder: '4–8 digits',
    showPin: 'Show PIN', hidePin: 'Hide PIN',
    loginButton: 'Sign in', loggingIn: 'Signing in…',
    loginFooter: 'KipKul Sdn Bhd · For KipKul staff only',
    errLoginStaffId: 'Enter your Staff ID.',
    errLoginPin: 'Enter your PIN (4–8 digits).',

    errInvalidCredentials: 'Staff ID or PIN is incorrect.',
    errAccountDisabled: 'This account has been disabled. Please contact your Admin.',
    errSessionExpired: 'Your session has ended. Please log in again.',
    errForbidden: 'You do not have permission to do that.',
    errValidation: 'Please check the form and try again.',
    errAlreadyClockedIn: 'You are already clocked in. Clock out first.',
    errNotClockedIn: 'You are not clocked in. Clock in first.',
    errAlreadyReviewed: 'This record has already been reviewed. Refresh to see the latest status.',
    errCannotReviewOwn: 'You cannot approve or reject your own record.',
    errDuplicateStaffId: 'That Staff ID already exists. Use a different Staff ID.',
    errSelfLockout: 'You cannot disable your own account or remove your own Admin role.',
    errLastAdmin: 'At least one active Admin must remain.',
    errNotFound: 'The record was not found. Refresh and try again.',
    errBusy: 'The server is busy. Please try again in a moment.',
    errNotConfigured: 'The API link is not set. Follow SETUP.md first.',
    errNetwork: 'Cannot reach the server. Check your internet connection and try again.',
    errBadResponse: 'The server gave an unexpected reply. Please try again.',
    errServer: 'Saving failed on the server. Please try again.',
    errLocked: 'This record is locked. Refresh to see the latest status.',
    errLeaveOverlap: 'You already have a leave request covering some of these dates.',
    errInsufficientBalance: 'The leave balance is not enough. Mark this leave as Unpaid instead.',

    errLocationUnsupported: 'Location is not supported on this device. You can still save without it.',
    errLocationDenied: 'Location access was blocked. You can still save without it, or allow location for this app in your browser settings and tap Retry.',
    errLocationUnavailable: 'Your location could not be found. You can still save without it, or move to a more open area and tap Retry.',
    errLocationTimeout: 'Finding your location took too long. You can still save without it, or tap Retry.',
    errJobRequired: 'Tick a job / site or type one (at least 2 characters).',
    errDate: 'Choose a valid date.',
    errDateInMonth: 'Choose a date inside {month}.',
    errTime: 'Enter a valid start and end time. They cannot be the same.',
    errOtHours: 'Overtime must be more than 0 and no more than 24 hours.',
    errArea: 'Enter the work area or site (2–140 characters).',
    errOtArea: 'Work area or department must be 80 characters or fewer.',
    errDescription: 'Enter a description (2–140 characters).',
    errAmount: 'Enter an amount more than RM 0.',
    errRemarks: 'Remarks must be 300 characters or fewer.',
    errComment: 'Comment must be 500 characters or fewer.',
    errReceiptRequired: 'Attach a receipt photo first.',
    errReceiptRead: 'That photo could not be read. Try another image.',
    errFileType: 'Choose a JPG, PNG or WebP image.',
    errReceiptSize: 'That photo is too large. Try a smaller image.',
    errPhotoBusy: 'Wait for the photo to finish processing.',
    errLeaveType: 'Choose a leave type.',
    errLeaveDates: 'Choose valid From and To dates. To cannot be before From.',
    errReason: 'Enter a reason (at least 2 characters).',
    errStaffId: 'Staff ID must be 2–20 characters: letters, numbers, dot, dash or underscore.',
    errName: 'Enter a name (2–80 characters).',
    errPin: 'PIN must be 4 to 8 digits.',
    errBalance: 'Leave balances must be between 0 and 365 days.',

    greetMorning: 'Good morning', greetAfternoon: 'Good afternoon', greetEvening: 'Good evening', greetNight: 'Good evening',
    todayStatus: "Today's status",
    statusNone: 'Not clocked in', statusOpen: 'On the clock', statusClosed: 'Clocked out',
    statusTitleNone: 'Ready to start', statusSubNone: 'You have not clocked in today.',
    statusTitleOpen: 'You are on the clock', statusSubOpen: 'Since {time} · {job}',
    statusTitleClosed: 'Shift complete', statusSubClosed: '{in} – {out} · {job}',
    clockIn: 'Clock In', clockOut: 'Clock Out', clockInHint: 'Start shift', clockOutHint: 'End shift',
    worked: 'Worked', goClockIn: 'Go to Clock In', goClockOut: 'Go to Clock Out', viewAttendance: 'View attendance',
    statusDraft: 'Draft', statusSubmitted: 'Waiting for HR', statusApproved: 'Approved', statusRejected: 'Rejected',
    statusCancelled: 'Cancelled', statusOpenRecord: 'Open', statusClosedRecord: 'Received by HR',
    pendingRequests: 'My pending items', noPendingTitle: 'Nothing pending',
    noPendingText: 'Leave requests and claims waiting for HR will appear here.',
    approvalsTitle: 'Pending HR action', noApprovalsTitle: 'All caught up',
    noApprovalsText: 'No claims, leave requests or petty cash are waiting for HR.',
    homeClaimItemTitle: 'Claim · {amount}', homeClaimSub: '{category} · {date}',
    homeLeaveItemTitle: '{type} · {days}', homePettyItemTitle: 'Petty cash · {area}',
    processLeave: 'Record leave', openPettyCash: 'Open petty cash', claimExpenseItem: 'Expense claim',
    pendingLeaveLabel: 'Leave request', pendingClaimLabel: 'Expense claim',

    attendanceTitle: 'Attendance', attendanceSub: 'Server time · Asia/Kuala_Lumpur',
    serverTimeLabel: 'Server time', serverTimeNow: 'Server time now',
    clockStateNoneTitle: 'Not clocked in', clockStateNoneSub: 'Tap Clock In to start your shift.',
    clockStateOpenTitle: 'Clocked in at {time}', clockStateOpenSub: '{job} · tap Clock Out when your shift ends.',
    clockStateClosedTitle: 'Clocked out at {time}', clockStateClosedSub: '{job} · {duration} worked.', inProgress: 'In progress',
    recentAttendance: 'Recent attendance', noAttendanceTitle: 'No attendance yet',
    noAttendanceText: 'Your clock in and clock out records will appear here.',
    jobSite: 'Job / site name', jobPlaceholder: 'Or type another job / site',
    jobTickHint: 'Tick one above, or type another job / site.', gpsInclude: 'Include GPS location (preferred)', gpsIncludeHint: 'Optional ? untick to submit without location.',
    punchSheetInSub: 'Confirm your job/site. Location is optional but preferred. The server time is recorded.',
    punchSheetOutSub: 'Confirm your job/site to close your shift. Location is optional but preferred.',
    gpsLoadingTitle: 'Getting your location…', gpsLoadingSub: 'Allow location access if your browser asks. This is optional — you can save without it.',
    gpsReadyTitle: 'Location captured', gpsReadySub: '{lat}, {lng} · ±{acc} m',
    gpsErrorTitle: 'Location not captured (optional)', gpsRetry: 'Retry',
    gpsNote: 'Location is optional but preferred. When captured, your GPS location is saved with this punch.', geoNotSupported: 'Not supported',
    confirmClockIn: 'Confirm Clock In', confirmClockOut: 'Confirm Clock Out',
    toastClockedIn: 'Clock in saved at {time}.', toastClockedOut: 'Clock out saved at {time}.',

    overtimeTitle: 'Overtime claim',
    otSub: 'Monthly OT Claim · {month}',
    otSubShort: 'Monthly OT Claim — filled in after overtime is worked.',
    otRecordOnlyNote: 'Record only — no approval needed. Hours are counted immediately and HR can view your claim.',
    otAddEntry: 'Add OT entry', otEditEntry: 'Edit OT entry', otSheetSub: 'Enter overtime you have already worked. Hours are calculated from start and end time.',
    otArea: 'Work area / department', otAreaPlaceholder: 'e.g. Service Team',
    otDate: 'Date', otDayType: 'Day type',
    otDayNormal: 'Normal', otDayNormalHint: 'Sun–Thu', otDayRest: 'Rest', otDayRestHint: 'Fri–Sat',
    otDayPublic: 'Public', otDayPublicHint: 'Holiday',
    otDayHint: 'Fri & Sat default to Rest Day. Choose Public for public holidays.',
    otStart: 'Start', otEnd: 'End', otHours: 'Hours', otHoursAuto: 'Hours (auto)', otHoursEmpty: '—',
    otRemarks: 'Remarks (optional)', otRemarksPlaceholder: 'What overtime work was done?',
    otSaveEntry: 'Save entry', toastOtEntrySaved: 'Overtime entry saved.', otDeleteEntryTitle: 'Remove this OT entry?',
    otDeleteEntryText: '{date} · {hours}. This cannot be undone.', toastOtEntryDeleted: 'Overtime entry removed.',
    otSubmit: 'Submit claim to HR', otReopen: 'Reopen for editing',
    otSubmitTitle: 'Submit OT claim?', otSubmitText: 'Your {month} claim ({hours}) will be sent to HR. You can reopen it if you need to make changes.',
    otReopenTitle: 'Reopen OT claim?', otReopenText: 'You can edit entries again, then submit the claim to HR once more.',
    toastOtSubmitted: 'OT claim submitted to HR.', toastOtReopened: 'OT claim reopened for editing.',
    otSubmittedNote: 'Submitted to HR on {date}. Reopen it to make changes.',
    otDraftNote: 'Draft — not yet submitted to HR.', otEmptyClaimNote: 'Overtime you have worked this month is recorded here after it happens.',
    otNoEntriesTitle: 'No overtime entries yet', otNoEntriesText: 'Tap Add OT entry to record overtime you have worked this month.',
    otTotalsNormal: 'Normal', otTotalsRest: 'Rest', otTotalsPublic: 'Public', otTotalsTotal: 'Total hours',
    otPrint: 'Print OT Claim', otHrViewTitle: 'OT claim · {name}', otHrViewSub: 'Record only — HR can view, but does not approve OT claims.',
    otHrClaimsTitle: 'Team OT claims · {month}', otHrClaimsSub: 'View only. OT claims are recorded, not approved.',
    otHrNoClaims: 'No team OT claims for this month.', otHrView: 'View claim',
    otHrArea: 'Work area', otHrEntries: '{count} entries',
    otClaimOf: '{name} · {staffId}',

    claimsTitle: 'Claims', claimsSub: 'Petty cash and personal expense claims · {month}',
    claimsTabPetty: 'Petty cash', claimsTabMine: 'My claims', claimsTabReview: 'Review', claimsTabReceipts: 'Receipts',
    claimMileage: 'Mileage', claimParking: 'Parking', claimToll: 'Toll', claimMaterial: 'Material', claimMeal: 'Meal', claimOthers: 'Others',

    pettyNewLedger: 'New petty cash ledger', pettyNewLedgerTitle: 'Open petty cash ledger',
    pettyNewLedgerSub: 'Each work area or site has one shared petty cash ledger per month.',
    pettyArea: 'Work area / site', pettyAreaPlaceholder: 'e.g. 4 Samarahan',
    pettyCreate: 'Open ledger', toastPettyCreated: 'Petty cash ledger opened.', toastPettyExists: 'That ledger already exists — opened it.',
    pettyTitle: 'Petty cash ledgers', pettyAddEntry: 'Add entry', pettyEditEntry: 'Edit petty cash entry',
    pettyEntrySheetSub: 'Record cash added to the float or an expense paid from it.',
    pettyType: 'Entry type', pettyTypeIn: 'Cash in', pettyTypeInHint: 'Float / top-up', pettyTypeOut: 'Expense out', pettyTypeOutHint: 'Paid from cash',
    pettyDate: 'Date', pettyDesc: 'Description', pettyDescPlaceholder: 'e.g. Float from office / Toll to site', pettyAmount: 'Amount (RM)',
    pettyReceiptRequired: 'Receipt photo (required)', pettyReceiptOptional: 'Replace receipt photo (optional)',
    pettyReceiptKeep: 'Current receipt is kept unless you choose a new photo.', pettyExistingReceipt: 'Receipt attached',
    pettySaveEntry: 'Save entry', toastPettyEntrySaved: 'Petty cash entry saved.',
    pettyDeleteTitle: 'Delete this petty cash entry?', pettyDeleteText: '{desc} · {amount}. The receipt photo will also be removed.',
    toastPettyEntryDeleted: 'Petty cash entry deleted.',
    pettyTotalIn: 'Cash in', pettyTotalOut: 'Expenses', pettyBalance: 'Balance', pettyBalanceShort: 'Bal',
    pettyNoLedgersTitle: 'No petty cash for {month}', pettyNoLedgersText: 'Open a ledger for your work area to record the cash float and expenses.',
    pettyNoEntries: 'No entries yet.', pettyBy: 'Opened by {name}', pettyEntryCount: '{count} entries',
    pettySubmit: 'Submit to HR', pettyReopen: 'Reopen ledger', pettyReceive: 'Mark received by HR',
    pettySubmitTitle: 'Submit petty cash ledger?', pettySubmitText: 'The {area} ledger ({count} entries, {balance} balance) will be sent to HR and locked for editing.',
    pettyReopenTitle: 'Reopen petty cash ledger?', pettyReopenText: 'The ledger becomes open for entries again. Submit it to HR again when finished.',
    toastPettySubmitted: 'Petty cash ledger sent to HR.', toastPettyReopened: 'Petty cash ledger reopened.', toastPettyReceived: 'Marked as received by HR.',
    pettySubmittedNote: 'Sent to HR on {date}. Locked until HR reopens it.',
    pettyClosedNote: 'Received by HR on {date}. Closed.', pettyOpenNote: 'Open for entries.',
    pettyPrintHandout: 'Print monthly handout', pettyLockNote: 'Only HR can reopen a ledger after it has been sent.',

    claimNew: 'New claim', claimNewTitle: 'New expense claim', claimEditTitle: 'Edit claim',
    claimSheetSub: 'Claim money you paid yourself. Attach the receipt photo.',
    claimDate: 'Date', claimDateHint: 'Claims are filed under the month of this date.',
    claimCategory: 'Category', claimDesc: 'Description', claimDescPlaceholder: 'e.g. Mileage to Samarahan site', claimAmount: 'Amount (RM)',
    claimReceiptRequired: 'Receipt photo (required)', claimReceiptReplace: 'Replace receipt photo (optional)',
    claimReceiptKeep: 'Current receipt is kept unless you choose a new photo.', claimSave: 'Save draft', claimSaveEdit: 'Save changes',
    toastClaimSaved: 'Claim saved as draft.', toastClaimUpdated: 'Claim updated.', toastClaimDeleted: 'Claim deleted.',
    claimDeleteTitle: 'Delete this claim?', claimDeleteText: '{desc} · {amount}. The draft and its receipt photo will be removed.',
    claimSubmit: 'Submit drafts to HR', claimSubmitTitle: 'Submit claims to HR?',
    claimSubmitText: '{count} draft claim(s) totalling {amount} for {month} will be sent to HR for review.',
    toastClaimsSubmitted: '{count} claim(s) submitted to HR.',
    claimNoClaimsTitle: 'No claims for {month}', claimNoClaimsText: 'Tap New claim to record an expense you paid yourself.',
    claimDraftNote: 'Draft — not yet submitted.', claimSubmittedNote: 'Waiting for HR review.',
    claimReviewedNote: 'Reviewed by {name} on {date}.', claimReviewComment: 'HR comment',
    claimDeleteBtn: 'Delete claim', claimEditBtn: 'Edit claim', claimNoReceipt: 'No receipt',
    claimDraftsTile: 'Drafts', claimWithHrTile: 'Waiting for HR', claimApprovedTile: 'Approved', claimRejectedTile: 'Rejected',
    claimReviewTitle: 'Review claims · {month}', claimPendingHead: 'Waiting for review', claimAllHead: 'All claims this month',
    claimApprove: 'Approve', claimReject: 'Reject',
    claimApproveTitle: 'Approve claim', claimRejectTitle: 'Reject claim',
    claimApproveSub: 'Your comment will be saved with the approval.', claimRejectSub: 'Your comment will be saved with the rejection.',
    claimApproveBanner: 'You are about to approve this claim.', claimRejectBanner: 'You are about to reject this claim.',
    claimConfirmApprove: 'Confirm approval', claimConfirmReject: 'Confirm rejection',
    toastClaimApproved: 'Claim approved.', toastClaimRejected: 'Claim rejected.',
    claimQueueEmptyTitle: 'No claims to review', claimQueueEmptyText: 'Submitted staff claims for {month} will appear here.',
    claimOwnNote: 'This is your own claim. It is recorded under My claims.',
    claimStaffLabel: 'Staff', claimTotalLabel: 'Total claimed', claimPrintMine: 'Print my claims',

    pettyFolderSummary: '{ledgers} ledger(s) · {entries} entry(ies) · Bal {balance}',
    receiptsTitle: 'Receipt folder · {month}', receiptsSub: 'All petty cash and personal claim receipts for {month}, grouped by staff.',
    receiptsEmptyTitle: 'No receipts this month', receiptsEmptyText: 'Receipt photos attached to petty cash expenses and personal claims are filed here for HR to view and download.',
    receiptsGroupPetty: 'Petty cash · {area}', receiptsGroupClaim: 'Personal claims · {name}',
    receiptsTagPetty: 'Petty cash · {area}', receiptsTagClaim: 'Personal claim',
    receiptsBreakPetty: 'Petty cash ({count})', receiptsBreakClaim: 'Claims ({count})',
    receiptsCount: '{count} receipt(s)', receiptsTotalCount: '{count} receipt(s) filed this month',
    receiptView: 'View receipt', receiptDownload: 'Download', receiptSheetSub: 'Receipt photo · {size} KB',
    receiptLoading: 'Loading receipt…', receiptFail: 'Could not load this receipt. Try again.', receiptLabel: 'Receipt',
    receiptPhotoAlt: 'Receipt photo',

    leaveTitle: 'Leave', leaveSub: 'Apply for leave and see your balances.',
    leaveBalancesTitle: 'My leave balances', leaveBalAnnual: 'Annual leave', leaveBalMedical: 'Medical leave', leaveDays: 'days',
    leaveBalNote: 'HR updates these balances when your leave is recorded.',
    leaveApply: 'Apply for leave', leaveApplyTitle: 'Leave request form', leavePrintForm: 'Print blank form',
    leaveApplySub: 'Fill in the KipKul Leave Request form. HR will record it and update your balance.',
    leaveType: 'Leave type', leaveTypeAnnual: 'Annual Leave', leaveTypeMedical: 'Medical Leave (MC)', leaveTypePersonal: 'Personal',
    leaveTypeMaternity: 'Maternity / Paternity', leaveTypeOthers: 'Others',
    leaveFrom: 'From', leaveTo: 'To', leaveTotalDays: 'Total days', leaveDaysCount: '{days} day(s)',
    leaveReason: 'Reason', leaveReasonPlaceholder: 'Why are you taking leave?',
    leaveApplyNote: 'HR records every request from this form. If your balance is not enough, HR may mark it as Unpaid (pay deducted).',
    leaveMyBalanceFor: 'Your {type} balance: {days} day(s)',
    leaveBalanceNotEnough: 'This is more than your current {type} balance. HR may mark it as Unpaid (pay deducted).',
    leaveSubmit: 'Send to HR', toastLeaveSent: 'Leave request sent to HR.',
    leaveMyRequests: 'My leave requests', leaveAllRequests: 'All leave requests',
    leaveNoRequestsTitle: 'No leave requests yet', leaveNoRequestsText: 'Tap Apply for leave to send a leave request to HR.',
    leaveNoAllTitle: 'No leave requests yet', leaveNoAllText: 'Staff leave requests will appear here once they apply.',
    leaveCancel: 'Cancel request', leaveCancelTitle: 'Cancel this leave request?',
    leaveCancelText: '{type} · {days} for {range}. It has not been recorded by HR yet.', toastLeaveCancelled: 'Leave request cancelled.',
    leavePendingTitle: 'Waiting for HR to record', leavePendingSub: 'Sent by staff. Record each request to update the leave balance.',
    leavePendingEmptyTitle: 'Nothing to record', leavePendingEmptyText: 'Staff leave requests waiting for HR will appear here.',
    leaveProcess: 'Record leave', leavePrint: 'Print form',
    leaveRecordTitle: 'Record leave request', leaveRecordSub: 'HR only. Approve or reject this request — balances and Unpaid status update when you save.',
    leaveDecision: 'Decision', leaveApprove: 'Approve', leaveReject: 'Reject',
    leavePayMode: 'How to record it', leavePayBalance: 'Deduct from {type} balance', leavePayBalanceHint: 'Remaining: {days} day(s)',
    leavePayUnpaid: 'Mark as Unpaid', leavePayUnpaidHint: 'No balance used — pay is deducted.',
    leaveNotEnoughTitle: 'Balance not enough', leaveNotEnoughText: 'The staff member has {balance} day(s) of {type} leave but requested {days} day(s). This leave must be marked as Unpaid.',
    leaveNonBalanceNote: '{type} does not use Annual or Medical balance. Approving records it as paid leave.',
    leaveStaffBalances: 'Staff balances now', leaveStaffBalNow: 'Annual {annual} · Medical {medical}',
    leaveRecordBtnApprove: 'Approve leave', leaveRecordBtnUnpaid: 'Approve as Unpaid', leaveRecordBtnBalance: 'Approve & deduct {days} day(s)', leaveRecordBtnReject: 'Reject request',
    leaveComment: 'HR comment (optional)', leaveCommentPlaceholder: 'e.g. Approved — balance deducted',
    toastLeaveApprovedBalance: 'Leave approved — {days} day(s) deducted from {type} balance.', toastLeaveApprovedUnpaid: 'Leave approved as Unpaid — no balance deducted.',
    toastLeaveApproved: 'Leave approved. Balance unchanged.', toastLeaveRejected: 'Leave request rejected.',
    leaveRecordedOn: 'Recorded by {name} on {date}.',
    leaveDetailBalance: '{type} balance −{days} day(s)', leaveDetailUnpaid: 'Unpaid — pay deducted', leaveDetailNoBalance: 'No leave balance used',
    leaveDetailCancelled: 'Cancelled by staff', leaveStatusSubmittedNote: 'Waiting for HR to record.',
    leaveBalanceAfter: 'Remaining {type} balance: {days} day(s)',

    printBtn: 'Print / Save PDF', printToolbar: 'Print preview',
    printCompany: 'KIPKUL SDN BHD', printOtTitle: 'OVERTIME CLAIM FORM', printLeaveTitle: 'LEAVE REQUEST FORM',
    printClaimsTitle: 'PETTY CASH & CLAIMS — MONTHLY SUMMARY', printMyClaimsTitle: 'MY EXPENSE CLAIMS',
    pfName: 'Employee Name', pfStaffId: 'Staff ID', pfArea: 'Work Area / Department', pfMonth: 'Month / Year', pfDate: 'Date',
    pfDay: 'Day', pfNormalDay: 'Normal Day (Sun–Thu)', pfRestDay: 'Rest Day (Fri–Sat)', pfPublicDay: 'Public Day',
    pfStart: 'Start', pfEnd: 'End', pfHours: 'Hours', pfRemarks: 'Remarks', pfTotal: 'TOTAL',
    pfTotalNormal: 'Normal Day hours', pfTotalRest: 'Rest Day hours', pfTotalPublic: 'Public Day hours', pfGrandTotal: 'Total overtime hours',
    pfApplicantSign: 'Applicant’s signature', pfDateLabel: 'Date', pfVerifiedBy: 'Verified by (HR)',
    pfOtNote: 'Record only — no approval required. Overtime hours above are counted as recorded.',
    pfLeaveTypeLabel: 'Leave type (tick one)', pfFrom: 'From', pfTo: 'To', pfTotalDays: 'Total days',
    pfBalances: 'Leave balances now (days)', pfAnnualShort: 'Annual', pfMedicalShort: 'Medical',
    pfReason: 'Reason', pfHrUse: 'For HR use', pfApproved: 'Approved', pfRejected: 'Rejected',
    pfBalanceDeduct: 'Balance deducted', pfUnpaid: 'Marked Unpaid (pay deducted)', pfNoBalance: 'No leave balance used',
    pfRecordedBy: 'Recorded by (HR)', pfHrComment: 'HR comment', pfNotRecorded: 'Waiting for HR to record',
    pfCancelled: 'Cancelled by staff', pfLeaveNote: 'Hand this form to HR. HR records the leave and updates the balance. Leave is marked Unpaid when the balance is not enough.',
    pfPettySection: 'A. Petty Cash', pfPersonalSection: 'B. Personal Expense Claims', pfPettyArea: 'Work area / site',
    pfCashIn: 'Cash in (RM)', pfExpenses: 'Expenses (RM)', pfBalance: 'Balance (RM)', pfBy: 'By', pfReceipt: 'Receipt',
    pfNoPetty: 'No petty cash ledgers for this month.', pfNoClaims: 'No personal claims for this month.',
    pfTotalCashIn: 'Total cash in', pfTotalExpenses: 'Total expenses', pfClosing: 'Closing balance',
    pfPreparedBy: 'Prepared by (HR)', pfReceivedBy: 'Received by', pfGenerated: 'Generated {date} · KipKul Staff App',
    pfYes: 'Yes', pfNo: 'No', pfClaimsTotal: 'Total claimed', pfStatus: 'Status', pfCategory: 'Category',
    pfDescription: 'Description', pfAmount: 'Amount (RM)', pfLedgerStatus: 'Status',
    pfClaimSummaryLine: '{claims} claim(s) · {receipts} receipt(s) on file · {amount} claimed',

    settingsTitle: 'Settings', settingsSub: 'Account, language and app preferences.',
    language: 'Language', languageSub: 'Choose the language used in the app.',
    langEnglish: 'English', langMalay: 'Bahasa Melayu',
    accountLabel: 'Account', adminLabel: 'Admin tools',
    staffManagement: 'Staff management',
    staffManagementSub: 'Add or edit staff, reset PINs, disable accounts and set leave balances.',
    logout: 'Log out', logoutConfirmTitle: 'Log out of KipKul?',
    logoutConfirmText: 'You will need your Staff ID and PIN to sign in again.',
    versionLabel: 'KipKul Staff · OT Claim, Claims & Leave · v0.2.0',

    staffTitle: 'Staff management', staffSubtitle: '{total} staff · {active} active', staffSubtitleLoading: 'Loading staff…',
    addStaff: 'Add staff', noStaffTitle: 'No staff yet', noStaffText: 'Tap Add staff to create the first account.',
    staffActive: 'Active', staffDisabled: 'Disabled',
    balancesSummary: 'Annual {annual} · Medical {medical} · Emergency {emergency} · Unpaid {unpaid}',
    addStaffTitle: 'Add staff', editStaffTitle: 'Edit staff',
    staffFormSubAdd: 'Create a login for a new staff member.', staffFormSubEdit: 'Update details, PIN, status or leave balances.',
    staffName: 'Full name', namePlaceholder: 'e.g. Ali bin Ahmad', role: 'Role',
    pinNewHint: '4–8 digits. The staff member uses this PIN to log in.',
    pinEditHint: 'Leave blank to keep the current PIN. Enter 4–8 digits to reset it.',
    pinPlaceholderNew: 'e.g. 2468', pinPlaceholderEdit: 'Leave blank to keep PIN',
    accountActive: 'Account active', accountActiveHint: 'Disabled staff cannot log in on any device.',
    selfEditHint: 'You cannot disable your own account or change your own role.',
    leaveBalances: 'Leave balances (days)',
    balAnnual: 'Annual', balMedical: 'Medical', balEmergency: 'Emergency', balUnpaid: 'Unpaid',
    staffIdReadonlyHint: 'Staff ID cannot be changed after the account is created.',
    saveStaff: 'Save staff', toastStaffAdded: '{name} was added.', toastStaffUpdated: '{name} was updated.'
  },
  ms: {
    navHome: 'Utama', navAttendance: 'Kehadiran', navClaims: 'Tuntutan', navLeave: 'Cuti',
    refresh: 'Muat semula', settings: 'Tetapan', loading: 'Memuatkan…', retry: 'Cuba lagi', loadErrorTitle: 'Gagal memuatkan',
    cancel: 'Batal', close: 'Tutup', save: 'Simpan', saving: 'Menyimpan…', loggingOut: 'Sedang log keluar…', confirm: 'Sahkan',
    back: 'Kembali', edit: 'Sunting', delete: 'Padam', remove: 'Buang', view: 'Lihat', add: 'Tambah',
    roleStaff: 'Staf', roleManager: 'Pengurus', roleAdmin: 'Admin',
    unitHr: 'jam', unitMin: 'min', unitHours: 'jam',
    monthLabel: 'Bulan', monthPrev: 'Bulan sebelumnya', monthNext: 'Bulan seterusnya',
    serverBusy: 'Menyimpan…',

    loginTagline: 'Mekanikal · Elektrikal · HVAC',
    loginTitle: 'Log masuk staf',
    loginSubtitle: 'Gunakan ID Staf dan PIN anda untuk meneruskan.',
    configWarning: 'Pautan API belum ditetapkan. Ikut SETUP.md dan tampal URL Web app Apps Script anda ke dalam app.js.',
    staffId: 'ID Staf', staffIdPlaceholder: 'cth. S001', pin: 'PIN', pinPlaceholder: '4–8 digit',
    showPin: 'Tunjuk PIN', hidePin: 'Sembunyi PIN',
    loginButton: 'Log masuk', loggingIn: 'Sedang log masuk…',
    loginFooter: 'KipKul Sdn Bhd · Untuk staf KipKul sahaja',
    errLoginStaffId: 'Masukkan ID Staf anda.',
    errLoginPin: 'Masukkan PIN anda (4–8 digit).',

    errInvalidCredentials: 'ID Staf atau PIN tidak betul.',
    errAccountDisabled: 'Akaun ini telah dinyahaktifkan. Sila hubungi Admin anda.',
    errSessionExpired: 'Sesi anda telah tamat. Sila log masuk semula.',
    errForbidden: 'Anda tidak mempunyai kebenaran untuk melakukan tindakan itu.',
    errValidation: 'Sila semak borang dan cuba lagi.',
    errAlreadyClockedIn: 'Anda sudah clock in. Sila clock out dahulu.',
    errNotClockedIn: 'Anda belum clock in. Sila clock in dahulu.',
    errAlreadyReviewed: 'Rekod ini telah pun disemak. Muat semula untuk melihat status terkini.',
    errCannotReviewOwn: 'Anda tidak boleh meluluskan atau menolak rekod anda sendiri.',
    errDuplicateStaffId: 'ID Staf itu sudah wujud. Gunakan ID Staf lain.',
    errSelfLockout: 'Anda tidak boleh menyahaktifkan akaun sendiri atau membuang peranan Admin anda sendiri.',
    errLastAdmin: 'Sekurang-kurangnya seorang Admin aktif mesti kekal.',
    errNotFound: 'Rekod tidak dijumpai. Muat semula dan cuba lagi.',
    errBusy: 'Pelayan sibuk. Sila cuba lagi sebentar lagi.',
    errNotConfigured: 'Pautan API belum ditetapkan. Ikut SETUP.md dahulu.',
    errNetwork: 'Tidak dapat menghubungi pelayan. Semak sambungan internet anda dan cuba lagi.',
    errBadResponse: 'Pelayan memberi jawapan yang tidak dijangka. Sila cuba lagi.',
    errServer: 'Gagal menyimpan di pelayan. Sila cuba lagi.',
    errLocked: 'Rekod ini dikunci. Muat semula untuk melihat status terkini.',
    errLeaveOverlap: 'Anda sudah ada permohonan cuti yang meliputi sebahagian tarikh ini.',
    errInsufficientBalance: 'Baki cuti tidak mencukupi. Tandakan cuti ini sebagai Tanpa Gaji.',

    errLocationUnsupported: 'Lokasi tidak disokong pada peranti ini. Anda masih boleh menyimpan tanpanya.',
    errLocationDenied: 'Akses lokasi disekat. Anda masih boleh menyimpan tanpanya, atau benarkan lokasi untuk aplikasi ini dalam tetapan pelayar dan tekan Cuba lagi.',
    errLocationUnavailable: 'Lokasi anda tidak dapat dikesan. Anda masih boleh menyimpan tanpanya, atau pergi ke kawasan yang lebih terbuka dan tekan Cuba lagi.',
    errLocationTimeout: 'Mengambil masa terlalu lama untuk mendapatkan lokasi. Anda masih boleh menyimpan tanpanya, atau tekan Cuba lagi.',
    errJobRequired: 'Tanda kerja / tapak atau taip satu (sekurang-kurangnya 2 aksara).',
    errDate: 'Pilih tarikh yang sah.',
    errDateInMonth: 'Pilih tarikh dalam {month}.',
    errTime: 'Masukkan waktu mula dan tamat yang sah. Kedua-duanya tidak boleh sama.',
    errOtHours: 'Kerja lebih masa mesti lebih daripada 0 dan tidak melebihi 24 jam.',
    errArea: 'Masukkan kawasan kerja atau tapak (2–140 aksara).',
    errOtArea: 'Kawasan kerja atau jabatan mestilah 80 aksara atau kurang.',
    errDescription: 'Masukkan keterangan (2–140 aksara).',
    errAmount: 'Masukkan jumlah lebih daripada RM 0.',
    errRemarks: 'Catatan mestilah 300 aksara atau kurang.',
    errComment: 'Komen mestilah 500 aksara atau kurang.',
    errReceiptRequired: 'Lampirkan gambar resit dahulu.',
    errReceiptRead: 'Gambar itu tidak dapat dibaca. Cuba gambar lain.',
    errFileType: 'Pilih gambar JPG, PNG atau WebP.',
    errReceiptSize: 'Gambar itu terlalu besar. Cuba gambar yang lebih kecil.',
    errPhotoBusy: 'Tunggu gambar selesai diproses.',
    errLeaveType: 'Pilih jenis cuti.',
    errLeaveDates: 'Pilih tarikh Dari dan Hingga yang sah. Hingga tidak boleh sebelum Dari.',
    errReason: 'Masukkan sebab (sekurang-kurangnya 2 aksara).',
    errStaffId: 'ID Staf mestilah 2–20 aksara: huruf, nombor, titik, sengkang atau garis bawah.',
    errName: 'Masukkan nama (2–80 aksara).',
    errPin: 'PIN mestilah 4 hingga 8 digit.',
    errBalance: 'Baki cuti mestilah antara 0 hingga 365 hari.',

    greetMorning: 'Selamat pagi', greetAfternoon: 'Selamat tengah hari', greetEvening: 'Selamat petang', greetNight: 'Selamat malam',
    todayStatus: 'Status hari ini',
    statusNone: 'Belum clock in', statusOpen: 'Sedang bekerja', statusClosed: 'Sudah clock out',
    statusTitleNone: 'Sedia untuk mula', statusSubNone: 'Anda belum clock in hari ini.',
    statusTitleOpen: 'Anda sedang bekerja', statusSubOpen: 'Sejak {time} · {job}',
    statusTitleClosed: 'Syif selesai', statusSubClosed: '{in} – {out} · {job}',
    clockIn: 'Clock In', clockOut: 'Clock Out', clockInHint: 'Mula syif', clockOutHint: 'Tamat syif',
    worked: 'Tempoh', goClockIn: 'Pergi ke Clock In', goClockOut: 'Pergi ke Clock Out', viewAttendance: 'Lihat kehadiran',
    statusDraft: 'Draf', statusSubmitted: 'Menunggu HR', statusApproved: 'Diluluskan', statusRejected: 'Ditolak',
    statusCancelled: 'Dibatalkan', statusOpenRecord: 'Dibuka', statusClosedRecord: 'Diterima HR',
    pendingRequests: 'Item belum selesai saya', noPendingTitle: 'Tiada item tertunda',
    noPendingText: 'Permohonan cuti dan tuntutan yang menunggu HR akan dipaparkan di sini.',
    approvalsTitle: 'Menunggu tindakan HR', noApprovalsTitle: 'Semua sudah selesai',
    noApprovalsText: 'Tiada tuntutan, permohonan cuti atau wang runcit yang menunggu HR.',
    homeClaimItemTitle: 'Tuntutan · {amount}', homeClaimSub: '{category} · {date}',
    homeLeaveItemTitle: '{type} · {days}', homePettyItemTitle: 'Wang runcit · {area}',
    processLeave: 'Rekod cuti', openPettyCash: 'Buka wang runcit', claimExpenseItem: 'Tuntutan perbelanjaan',
    pendingLeaveLabel: 'Permohonan cuti', pendingClaimLabel: 'Tuntutan perbelanjaan',

    attendanceTitle: 'Kehadiran', attendanceSub: 'Masa pelayan · Asia/Kuala_Lumpur',
    serverTimeLabel: 'Masa pelayan', serverTimeNow: 'Masa pelayan sekarang',
    clockStateNoneTitle: 'Belum clock in', clockStateNoneSub: 'Tekan Clock In untuk memulakan syif.',
    clockStateOpenTitle: 'Clock in pada {time}', clockStateOpenSub: '{job} · tekan Clock Out apabila syif tamat.',
    clockStateClosedTitle: 'Clock out pada {time}', clockStateClosedSub: '{job} · {duration} bekerja.', inProgress: 'Sedang berjalan',
    recentAttendance: 'Kehadiran terkini', noAttendanceTitle: 'Belum ada kehadiran',
    noAttendanceText: 'Rekod clock in dan clock out anda akan dipaparkan di sini.',
    jobSite: 'Nama kerja / tapak', jobPlaceholder: 'Atau taip kerja / tapak lain',
    jobTickHint: 'Tanda satu di atas, or taip kerja / tapak lain.', gpsInclude: 'Sertakan lokasi GPS (diutamakan)', gpsIncludeHint: 'Pilihan ? nyah tanda untuk hantar tanpa lokasi.',
    punchSheetInSub: 'Sahkan kerja/tapak anda. Lokasi adalah pilihan tetapi diutamakan. Masa pelayan akan direkodkan.',
    punchSheetOutSub: 'Sahkan kerja/tapak anda untuk menamatkan syif. Lokasi adalah pilihan tetapi diutamakan.',
    gpsLoadingTitle: 'Mendapatkan lokasi anda…', gpsLoadingSub: 'Benarkan akses lokasi jika pelayar meminta. Ini pilihan — anda boleh menyimpan tanpanya.',
    gpsReadyTitle: 'Lokasi diperoleh', gpsReadySub: '{lat}, {lng} · ±{acc} m',
    gpsErrorTitle: 'Lokasi tidak diperoleh (pilihan)', gpsRetry: 'Cuba lagi',
    gpsNote: 'Lokasi adalah pilihan tetapi diutamakan. Jika diperoleh, lokasi GPS anda disimpan bersama rekod ini.', geoNotSupported: 'Tidak disokong',
    confirmClockIn: 'Sahkan Clock In', confirmClockOut: 'Sahkan Clock Out',
    toastClockedIn: 'Clock in disimpan pada {time}.', toastClockedOut: 'Clock out disimpan pada {time}.',

    overtimeTitle: 'Tuntutan kerja lebih masa',
    otSub: 'Tuntutan OT bulanan · {month}',
    otSubShort: 'Tuntutan OT bulanan — diisi selepas kerja lebih masa dilakukan.',
    otRecordOnlyNote: 'Rekod sahaja — kelulusan tidak diperlukan. Jam dikira serta-merta dan HR boleh melihat tuntutan anda.',
    otAddEntry: 'Tambah entri OT', otEditEntry: 'Sunting entri OT', otSheetSub: 'Masukkan kerja lebih masa yang sudah dilakukan. Jam dikira daripada waktu mula dan tamat.',
    otArea: 'Kawasan kerja / jabatan', otAreaPlaceholder: 'cth. Pasukan Servis',
    otDate: 'Tarikh', otDayType: 'Jenis hari',
    otDayNormal: 'Biasa', otDayNormalHint: 'Ahd–Kha', otDayRest: 'Rehat', otDayRestHint: 'Jum–Sab',
    otDayPublic: 'Am', otDayPublicHint: 'Kelepasan',
    otDayHint: 'Jumaat & Sabtu lalai sebagai Hari Rehat. Pilih Am untuk cuti umum.',
    otStart: 'Mula', otEnd: 'Tamat', otHours: 'Jam', otHoursAuto: 'Jam (auto)', otHoursEmpty: '—',
    otRemarks: 'Catatan (pilihan)', otRemarksPlaceholder: 'Apa kerja lebih masa yang dilakukan?',
    otSaveEntry: 'Simpan entri', toastOtEntrySaved: 'Entri kerja lebih masa disimpan.', otDeleteEntryTitle: 'Buang entri OT ini?',
    otDeleteEntryText: '{date} · {hours}. Tindakan ini tidak boleh dibatalkan.', toastOtEntryDeleted: 'Entri kerja lebih masa dibuang.',
    otSubmit: 'Hantar tuntutan ke HR', otReopen: 'Buka semula untuk suntingan',
    otSubmitTitle: 'Hantar tuntutan OT?', otSubmitText: 'Tuntutan {month} anda ({hours}) akan dihantar kepada HR. Anda boleh membukanya semula jika perlu membuat perubahan.',
    otReopenTitle: 'Buka semula tuntutan OT?', otReopenText: 'Anda boleh menyunting entri semula, kemudian menghantar tuntutan kepada HR sekali lagi.',
    toastOtSubmitted: 'Tuntutan OT dihantar kepada HR.', toastOtReopened: 'Tuntutan OT dibuka semula untuk suntingan.',
    otSubmittedNote: 'Dihantar kepada HR pada {date}. Buka semula untuk membuat perubahan.',
    otDraftNote: 'Draf — belum dihantar kepada HR.', otEmptyClaimNote: 'Kerja lebih masa yang anda lakukan bulan ini direkodkan di sini selepas ia berlaku.',
    otNoEntriesTitle: 'Belum ada entri kerja lebih masa', otNoEntriesText: 'Tekan Tambah entri OT untuk merekod kerja lebih masa yang dilakukan bulan ini.',
    otTotalsNormal: 'Biasa', otTotalsRest: 'Rehat', otTotalsPublic: 'Am', otTotalsTotal: 'Jumlah jam',
    otPrint: 'Cetak Tuntutan OT', otHrViewTitle: 'Tuntutan OT · {name}', otHrViewSub: 'Rekod sahaja — HR boleh melihat, tetapi tidak meluluskan tuntutan OT.',
    otHrClaimsTitle: 'Tuntutan OT pasukan · {month}', otHrClaimsSub: 'Lihat sahaja. Tuntutan OT direkodkan, bukan diluluskan.',
    otHrNoClaims: 'Tiada tuntutan OT pasukan untuk bulan ini.', otHrView: 'Lihat tuntutan',
    otHrArea: 'Kawasan kerja', otHrEntries: '{count} entri',
    otClaimOf: '{name} · {staffId}',

    claimsTitle: 'Tuntutan', claimsSub: 'Wang runcit dan tuntutan perbelanjaan peribadi · {month}',
    claimsTabPetty: 'Wang runcit', claimsTabMine: 'Tuntutan saya', claimsTabReview: 'Semakan', claimsTabReceipts: 'Resit',
    claimMileage: 'Perbatuan', claimParking: 'Parkir', claimToll: 'Tol', claimMaterial: 'Bahan', claimMeal: 'Makan', claimOthers: 'Lain-lain',

    pettyNewLedger: 'Ledger wang runcit baharu', pettyNewLedgerTitle: 'Buka ledger wang runcit',
    pettyNewLedgerSub: 'Setiap kawasan kerja atau tapak mempunyai satu ledger wang runcit dikongsi setiap bulan.',
    pettyArea: 'Kawasan kerja / tapak', pettyAreaPlaceholder: 'cth. 4 Samarahan',
    pettyCreate: 'Buka ledger', toastPettyCreated: 'Ledger wang runcit dibuka.', toastPettyExists: 'Ledger itu sudah wujud — dibuka.',
    pettyTitle: 'Ledger wang runcit', pettyAddEntry: 'Tambah entri', pettyEditEntry: 'Sunting entri wang runcit',
    pettyEntrySheetSub: 'Rekod tunai yang ditambah pada modal atau perbelanjaan yang dibayar daripadanya.',
    pettyType: 'Jenis entri', pettyTypeIn: 'Tunai masuk', pettyTypeInHint: 'Modal / tambahan', pettyTypeOut: 'Perbelanjaan', pettyTypeOutHint: 'Dibayar dari tunai',
    pettyDate: 'Tarikh', pettyDesc: 'Keterangan', pettyDescPlaceholder: 'cth. Modal dari pejabat / Tol ke tapak', pettyAmount: 'Jumlah (RM)',
    pettyReceiptRequired: 'Gambar resit (wajib)', pettyReceiptOptional: 'Ganti gambar resit (pilihan)',
    pettyReceiptKeep: 'Resit semasa dikekalkan melainkan anda pilih gambar baharu.', pettyExistingReceipt: 'Resit dilampirkan',
    pettySaveEntry: 'Simpan entri', toastPettyEntrySaved: 'Entri wang runcit disimpan.',
    pettyDeleteTitle: 'Padam entri wang runcit ini?', pettyDeleteText: '{desc} · {amount}. Gambar resit juga akan dibuang.',
    toastPettyEntryDeleted: 'Entri wang runcit dipadam.',
    pettyTotalIn: 'Tunai masuk', pettyTotalOut: 'Perbelanjaan', pettyBalance: 'Baki', pettyBalanceShort: 'Baki',
    pettyNoLedgersTitle: 'Tiada wang runcit untuk {month}', pettyNoLedgersText: 'Buka ledger untuk kawasan kerja anda bagi merekod modal tunai dan perbelanjaan.',
    pettyNoEntries: 'Belum ada entri.', pettyBy: 'Dibuka oleh {name}', pettyEntryCount: '{count} entri',
    pettySubmit: 'Hantar ke HR', pettyReopen: 'Buka semula ledger', pettyReceive: 'Tanda diterima oleh HR',
    pettySubmitTitle: 'Hantar ledger wang runcit?', pettySubmitText: 'Ledger {area} ({count} entri, baki {balance}) akan dihantar kepada HR dan dikunci untuk suntingan.',
    pettyReopenTitle: 'Buka semula ledger wang runcit?', pettyReopenText: 'Ledger dibuka semula untuk entri. Hantar semula kepada HR setelah selesai.',
    toastPettySubmitted: 'Ledger wang runcit dihantar kepada HR.', toastPettyReopened: 'Ledger wang runcit dibuka semula.', toastPettyReceived: 'Ditanda sebagai diterima oleh HR.',
    pettySubmittedNote: 'Dihantar kepada HR pada {date}. Dikunci sehingga HR membukanya semula.',
    pettyClosedNote: 'Diterima oleh HR pada {date}. Ditutup.', pettyOpenNote: 'Dibuka untuk entri.',
    pettyPrintHandout: 'Cetak ringkasan bulanan', pettyLockNote: 'Hanya HR boleh membuka semula ledger selepas ia dihantar.',

    claimNew: 'Tuntutan baharu', claimNewTitle: 'Tuntutan perbelanjaan baharu', claimEditTitle: 'Sunting tuntutan',
    claimSheetSub: 'Tuntut wang yang anda bayar sendiri. Lampirkan gambar resit.',
    claimDate: 'Tarikh', claimDateHint: 'Tuntutan difailkan di bawah bulan tarikh ini.',
    claimCategory: 'Kategori', claimDesc: 'Keterangan', claimDescPlaceholder: 'cth. Perbatuan ke tapak Samarahan', claimAmount: 'Jumlah (RM)',
    claimReceiptRequired: 'Gambar resit (wajib)', claimReceiptReplace: 'Ganti gambar resit (pilihan)',
    claimReceiptKeep: 'Resit semasa dikekalkan melainkan anda pilih gambar baharu.', claimSave: 'Simpan draf', claimSaveEdit: 'Simpan perubahan',
    toastClaimSaved: 'Tuntutan disimpan sebagai draf.', toastClaimUpdated: 'Tuntutan dikemas kini.', toastClaimDeleted: 'Tuntutan dipadam.',
    claimDeleteTitle: 'Padam tuntutan ini?', claimDeleteText: '{desc} · {amount}. Draf dan gambar resitnya akan dibuang.',
    claimSubmit: 'Hantar draf ke HR', claimSubmitTitle: 'Hantar tuntutan kepada HR?',
    claimSubmitText: '{count} draf tuntutan berjumlah {amount} untuk {month} akan dihantar kepada HR untuk semakan.',
    toastClaimsSubmitted: '{count} tuntutan dihantar kepada HR.',
    claimNoClaimsTitle: 'Tiada tuntutan untuk {month}', claimNoClaimsText: 'Tekan Tuntutan baharu untuk merekod perbelanjaan yang anda bayar sendiri.',
    claimDraftNote: 'Draf — belum dihantar.', claimSubmittedNote: 'Menunggu semakan HR.',
    claimReviewedNote: 'Disemak oleh {name} pada {date}.', claimReviewComment: 'Komen HR',
    claimDeleteBtn: 'Padam tuntutan', claimEditBtn: 'Sunting tuntutan', claimNoReceipt: 'Tiada resit',
    claimDraftsTile: 'Draf', claimWithHrTile: 'Menunggu HR', claimApprovedTile: 'Diluluskan', claimRejectedTile: 'Ditolak',
    claimReviewTitle: 'Semakan tuntutan · {month}', claimPendingHead: 'Menunggu semakan', claimAllHead: 'Semua tuntutan bulan ini',
    claimApprove: 'Luluskan', claimReject: 'Tolak',
    claimApproveTitle: 'Luluskan tuntutan', claimRejectTitle: 'Tolak tuntutan',
    claimApproveSub: 'Komen anda akan disimpan bersama kelulusan.', claimRejectSub: 'Komen anda akan disimpan bersama penolakan.',
    claimApproveBanner: 'Anda akan meluluskan tuntutan ini.', claimRejectBanner: 'Anda akan menolak tuntutan ini.',
    claimConfirmApprove: 'Sahkan kelulusan', claimConfirmReject: 'Sahkan penolakan',
    toastClaimApproved: 'Tuntutan diluluskan.', toastClaimRejected: 'Tuntutan ditolak.',
    claimQueueEmptyTitle: 'Tiada tuntutan untuk disemak', claimQueueEmptyText: 'Tuntutan staf yang dihantar untuk {month} akan dipaparkan di sini.',
    claimOwnNote: 'Ini tuntutan anda sendiri. Ia direkodkan di bawah Tuntutan saya.',
    claimStaffLabel: 'Staf', claimTotalLabel: 'Jumlah dituntut', claimPrintMine: 'Cetak tuntutan saya',

    pettyFolderSummary: '{ledgers} ledger · {entries} entri · Baki {balance}',
    receiptsTitle: 'Folder resit · {month}', receiptsSub: 'Semua resit wang runcit dan tuntutan peribadi untuk {month}, dikumpulkan mengikut staf.',
    receiptsEmptyTitle: 'Tiada resit bulan ini', receiptsEmptyText: 'Gambar resit bagi perbelanjaan wang runcit dan tuntutan peribadi difailkan di sini untuk dilihat dan dimuat turun oleh HR.',
    receiptsGroupPetty: 'Wang runcit · {area}', receiptsGroupClaim: 'Tuntutan peribadi · {name}',
    receiptsTagPetty: 'Wang runcit · {area}', receiptsTagClaim: 'Tuntutan peribadi',
    receiptsBreakPetty: 'Wang runcit ({count})', receiptsBreakClaim: 'Tuntutan ({count})',
    receiptsCount: '{count} resit', receiptsTotalCount: '{count} resit difailkan bulan ini',
    receiptView: 'Lihat resit', receiptDownload: 'Muat turun', receiptSheetSub: 'Gambar resit · {size} KB',
    receiptLoading: 'Memuatkan resit…', receiptFail: 'Resit ini tidak dapat dimuatkan. Cuba lagi.', receiptLabel: 'Resit',
    receiptPhotoAlt: 'Gambar resit',

    leaveTitle: 'Cuti', leaveSub: 'Mohon cuti dan lihat baki anda.',
    leaveBalancesTitle: 'Baki cuti saya', leaveBalAnnual: 'Cuti tahunan', leaveBalMedical: 'Cuti sakit', leaveDays: 'hari',
    leaveBalNote: 'HR mengemas kini baki ini apabila cuti anda direkodkan.',
    leaveApply: 'Mohon cuti', leaveApplyTitle: 'Borang permohonan cuti', leavePrintForm: 'Cetak borang kosong',
    leaveApplySub: 'Isi Borang Permohonan Cuti KipKul. HR akan merekodnya dan mengemas kini baki anda.',
    leaveType: 'Jenis cuti', leaveTypeAnnual: 'Cuti Tahunan', leaveTypeMedical: 'Cuti Sakit (MC)', leaveTypePersonal: 'Peribadi',
    leaveTypeMaternity: 'Bersalin / Bapa', leaveTypeOthers: 'Lain-lain',
    leaveFrom: 'Dari', leaveTo: 'Hingga', leaveTotalDays: 'Jumlah hari', leaveDaysCount: '{days} hari',
    leaveReason: 'Sebab', leaveReasonPlaceholder: 'Mengapa anda mengambil cuti?',
    leaveApplyNote: 'HR merekod setiap permohonan daripada borang ini. Jika baki tidak mencukupi, HR boleh menandakannya sebagai Tanpa Gaji (potongan gaji).',
    leaveMyBalanceFor: 'Baki {type} anda: {days} hari',
    leaveBalanceNotEnough: 'Ini melebihi baki {type} semasa anda. HR boleh menandakannya sebagai Tanpa Gaji (potongan gaji).',
    leaveSubmit: 'Hantar ke HR', toastLeaveSent: 'Permohonan cuti dihantar kepada HR.',
    leaveMyRequests: 'Permohonan cuti saya', leaveAllRequests: 'Semua permohonan cuti',
    leaveNoRequestsTitle: 'Belum ada permohonan cuti', leaveNoRequestsText: 'Tekan Mohon cuti untuk menghantar permohonan cuti kepada HR.',
    leaveNoAllTitle: 'Belum ada permohonan cuti', leaveNoAllText: 'Permohonan cuti staf akan dipaparkan di sini apabila mereka memohon.',
    leaveCancel: 'Batal permohonan', leaveCancelTitle: 'Batal permohonan cuti ini?',
    leaveCancelText: '{type} · {days} untuk {range}. Ia belum direkodkan oleh HR lagi.', toastLeaveCancelled: 'Permohonan cuti dibatalkan.',
    leavePendingTitle: 'Menunggu HR merekod', leavePendingSub: 'Dihantar oleh staf. Rekod setiap permohonan untuk mengemas kini baki cuti.',
    leavePendingEmptyTitle: 'Tiada apa untuk direkod', leavePendingEmptyText: 'Permohonan cuti staf yang menunggu HR akan dipaparkan di sini.',
    leaveProcess: 'Rekod cuti', leavePrint: 'Cetak borang',
    leaveRecordTitle: 'Rekod permohonan cuti', leaveRecordSub: 'HR sahaja. Luluskan atau tolak permohonan ini — baki dan status Tanpa Gaji dikemas kini apabila anda menyimpan.',
    leaveDecision: 'Keputusan', leaveApprove: 'Luluskan', leaveReject: 'Tolak',
    leavePayMode: 'Cara merekod', leavePayBalance: 'Tolak dari baki {type}', leavePayBalanceHint: 'Baki: {days} hari',
    leavePayUnpaid: 'Tanda sebagai Tanpa Gaji', leavePayUnpaidHint: 'Tiada baki digunakan — gaji dipotong.',
    leaveNotEnoughTitle: 'Baki tidak mencukupi', leaveNotEnoughText: 'Staf mempunyai {balance} hari cuti {type} tetapi memohon {days} hari. Cuti ini mesti ditanda sebagai Tanpa Gaji.',
    leaveNonBalanceNote: '{type} tidak menggunakan baki Tahunan atau Sakit. Meluluskannya merekodkan cuti berbayar.',
    leaveStaffBalances: 'Baki staf sekarang', leaveStaffBalNow: 'Tahunan {annual} · Sakit {medical}',
    leaveRecordBtnApprove: 'Luluskan cuti', leaveRecordBtnUnpaid: 'Luluskan sebagai Tanpa Gaji', leaveRecordBtnBalance: 'Lulus & tolak {days} hari', leaveRecordBtnReject: 'Tolak permohonan',
    leaveComment: 'Komen HR (pilihan)', leaveCommentPlaceholder: 'cth. Diluluskan — baki ditolak',
    toastLeaveApprovedBalance: 'Cuti diluluskan — {days} hari ditolak dari baki {type}.', toastLeaveApprovedUnpaid: 'Cuti diluluskan sebagai Tanpa Gaji — tiada baki ditolak.',
    toastLeaveApproved: 'Cuti diluluskan. Baki tidak berubah.', toastLeaveRejected: 'Permohonan cuti ditolak.',
    leaveRecordedOn: 'Direkod oleh {name} pada {date}.',
    leaveDetailBalance: 'Baki {type} −{days} hari', leaveDetailUnpaid: 'Tanpa Gaji — gaji dipotong', leaveDetailNoBalance: 'Tiada baki cuti digunakan',
    leaveDetailCancelled: 'Dibatalkan oleh staf', leaveStatusSubmittedNote: 'Menunggu HR merekod.',
    leaveBalanceAfter: 'Baki {type} terkini: {days} hari',

    printBtn: 'Cetak / Simpan PDF', printToolbar: 'Pratonton cetakan',
    printCompany: 'KIPKUL SDN BHD', printOtTitle: 'BORANG TUNTUTAN KERJA LEBIH MASA', printLeaveTitle: 'BORANG PERMOHONAN CUTI',
    printClaimsTitle: 'WANG RUNCIT & TUNTUTAN — RINGKASAN BULANAN', printMyClaimsTitle: 'TUNTUTAN PERBELANJAAN SAYA',
    pfName: 'Nama Pekerja', pfStaffId: 'ID Staf', pfArea: 'Kawasan Kerja / Jabatan', pfMonth: 'Bulan / Tahun', pfDate: 'Tarikh',
    pfDay: 'Hari', pfNormalDay: 'Hari Biasa (Ahd–Kha)', pfRestDay: 'Hari Rehat (Jum–Sab)', pfPublicDay: 'Hari Kelepasan Am',
    pfStart: 'Mula', pfEnd: 'Tamat', pfHours: 'Jam', pfRemarks: 'Catatan', pfTotal: 'JUMLAH',
    pfTotalNormal: 'Jam Hari Biasa', pfTotalRest: 'Jam Hari Rehat', pfTotalPublic: 'Jam Hari Kelepasan Am', pfGrandTotal: 'Jumlah jam kerja lebih masa',
    pfApplicantSign: 'Tandatangan Pemohon', pfDateLabel: 'Tarikh', pfVerifiedBy: 'Disemak oleh (HR)',
    pfOtNote: 'Rekod sahaja — kelulusan tidak diperlukan. Jam kerja lebih masa di atas dikira seperti direkodkan.',
    pfLeaveTypeLabel: 'Jenis cuti (tanda satu)', pfFrom: 'Dari', pfTo: 'Hingga', pfTotalDays: 'Jumlah hari',
    pfBalances: 'Baki cuti sekarang (hari)', pfAnnualShort: 'Tahunan', pfMedicalShort: 'Sakit',
    pfReason: 'Sebab', pfHrUse: 'Untuk kegunaan HR', pfApproved: 'Diluluskan', pfRejected: 'Ditolak',
    pfBalanceDeduct: 'Baki ditolak', pfUnpaid: 'Ditanda Tanpa Gaji (gaji dipotong)', pfNoBalance: 'Tiada baki cuti digunakan',
    pfRecordedBy: 'Direkod oleh (HR)', pfHrComment: 'Komen HR', pfNotRecorded: 'Menunggu HR merekod',
    pfCancelled: 'Dibatalkan oleh staf', pfLeaveNote: 'Serahkan borang ini kepada HR. HR merekod cuti dan mengemas kini baki. Cuti ditanda Tanpa Gaji apabila baki tidak mencukupi.',
    pfPettySection: 'A. Wang Runcit', pfPersonalSection: 'B. Tuntutan Perbelanjaan Peribadi', pfPettyArea: 'Kawasan kerja / tapak',
    pfCashIn: 'Tunai masuk (RM)', pfExpenses: 'Perbelanjaan (RM)', pfBalance: 'Baki (RM)', pfBy: 'Oleh', pfReceipt: 'Resit',
    pfNoPetty: 'Tiada ledger wang runcit untuk bulan ini.', pfNoClaims: 'Tiada tuntutan peribadi untuk bulan ini.',
    pfTotalCashIn: 'Jumlah tunai masuk', pfTotalExpenses: 'Jumlah perbelanjaan', pfClosing: 'Baki penutup',
    pfPreparedBy: 'Disediakan oleh (HR)', pfReceivedBy: 'Diterima oleh', pfGenerated: 'Dijana {date} · Aplikasi Staf KipKul',
    pfYes: 'Ada', pfNo: 'Tiada', pfClaimsTotal: 'Jumlah dituntut', pfStatus: 'Status', pfCategory: 'Kategori',
    pfDescription: 'Keterangan', pfAmount: 'Jumlah (RM)', pfLedgerStatus: 'Status',
    pfClaimSummaryLine: '{claims} tuntutan · {receipts} resit difailkan · {amount} dituntut',

    settingsTitle: 'Tetapan', settingsSub: 'Akaun, bahasa dan pilihan aplikasi.',
    language: 'Bahasa', languageSub: 'Pilih bahasa yang digunakan dalam aplikasi.',
    langEnglish: 'English', langMalay: 'Bahasa Melayu',
    accountLabel: 'Akaun', adminLabel: 'Alat Admin',
    staffManagement: 'Pengurusan staf',
    staffManagementSub: 'Tambah atau sunting staf, tetapkan semula PIN, nyahaktif akaun dan tetapkan baki cuti.',
    logout: 'Log keluar', logoutConfirmTitle: 'Log keluar dari KipKul?',
    logoutConfirmText: 'Anda memerlukan ID Staf dan PIN untuk log masuk semula.',
    versionLabel: 'KipKul Staff · Tuntutan OT, Tuntutan & Cuti · v0.2.0',

    staffTitle: 'Pengurusan staf', staffSubtitle: '{total} staf · {active} aktif', staffSubtitleLoading: 'Memuatkan staf…',
    addStaff: 'Tambah staf', noStaffTitle: 'Belum ada staf', noStaffText: 'Tekan Tambah staf untuk mencipta akaun pertama.',
    staffActive: 'Aktif', staffDisabled: 'Dinyahaktifkan',
    balancesSummary: 'Tahunan {annual} · Sakit {medical} · Kecemasan {emergency} · Tanpa gaji {unpaid}',
    addStaffTitle: 'Tambah staf', editStaffTitle: 'Sunting staf',
    staffFormSubAdd: 'Cipta log masuk untuk ahli staf baharu.', staffFormSubEdit: 'Kemas kini butiran, PIN, status atau baki cuti.',
    staffName: 'Nama penuh', namePlaceholder: 'cth. Ali bin Ahmad', role: 'Peranan',
    pinNewHint: '4–8 digit. Ahli staf menggunakan PIN ini untuk log masuk.',
    pinEditHint: 'Biarkan kosong untuk mengekalkan PIN semasa. Masukkan 4–8 digit untuk menetapkan semula.',
    pinPlaceholderNew: 'cth. 2468', pinPlaceholderEdit: 'Biarkan kosong untuk kekalkan PIN',
    accountActive: 'Akaun aktif', accountActiveHint: 'Staf dinyahaktifkan tidak boleh log masuk pada mana-mana peranti.',
    selfEditHint: 'Anda tidak boleh menyahaktifkan akaun sendiri atau menukar peranan sendiri.',
    leaveBalances: 'Baki cuti (hari)',
    balAnnual: 'Tahunan', balMedical: 'Sakit', balEmergency: 'Kecemasan', balUnpaid: 'Tanpa gaji',
    staffIdReadonlyHint: 'ID Staf tidak boleh ditukar selepas akaun dicipta.',
    saveStaff: 'Simpan staf', toastStaffAdded: '{name} telah ditambah.', toastStaffUpdated: '{name} telah dikemas kini.'
  }
};

/* Extra strings for the Phase 2 receipt picker, print view and Leave/Claims helpers. */
Object.assign(I18N.en, {
  receiptPick: 'Add receipt photo',
  receiptChange: 'Change photo',
  receiptRemove: 'Remove',
  receiptProcessing: 'Preparing photo…',
  receiptHint: 'JPG, PNG or WebP. The photo is resized and compressed before upload.',
  receiptOnFile: 'Receipt on file',
  reasonLabel: 'Reason',
  claimCommentPlaceholder: 'e.g. Receipt is not clear / amount does not match the receipt',
  errLeaveTooLong: 'Leave must be between 1 and 365 days.',
  otClaimHeading: 'My OT Claim',
  otBackToMine: 'Back to my OT claim',
  pettyReceiveTitle: 'Receive petty cash?',
  pettyReceiveText: 'Mark the {area} petty cash balance of {balance} as received by HR? The ledger will be closed.'
});
Object.assign(I18N.ms, {
  receiptPick: 'Tambah foto resit',
  receiptChange: 'Tukar foto',
  receiptRemove: 'Buang',
  receiptProcessing: 'Menyediakan foto…',
  receiptHint: 'JPG, PNG atau WebP. Foto dikecilkan dan dimampatkan sebelum dimuat naik.',
  receiptOnFile: 'Resit dalam fail',
  reasonLabel: 'Sebab',
  claimCommentPlaceholder: 'cth. Resit tidak jelas / jumlah tidak sepadan dengan resit',
  errLeaveTooLong: 'Cuti mesti antara 1 hingga 365 hari.',
  otClaimHeading: 'Tuntutan OT Saya',
  otBackToMine: 'Kembali ke tuntutan OT saya',
  pettyReceiveTitle: 'Terima tunai runcit?',
  pettyReceiveText: 'Tandakan baki tunai runcit {area} sebanyak {balance} sebagai diterima oleh HR? Lejar akan ditutup.'
});

/* --------------------------------------------------------------------------
   3. STATE + SMALL HELPERS
   -------------------------------------------------------------------------- */
const state = {
  token: null,
  user: null,
  lang: 'en',
  tab: 'home',
  home: null,
  homeStale: false,
  attendance: null,
  overtime: null,
  attendanceMonth: '',
  otTarget: '',
  claims: null,
  claimsMonth: '',
  claimsSubTab: 'petty',
  claimsOpenFolders: { petty: {}, receipts: {} },
  highlightLedger: '',
  scrollToOt: false,
  leave: null,
  staffList: null,
  serverOffsetMs: 0,
  loadSeq: 0,
  staffSeq: 0,
  clockTimer: null,
  sheetLocked: false,
  sheetOpen: false,
  loginBusy: false,
  loginErrorKey: ''
};

const $ = (selector, root) => (root || document).querySelector(selector);
const $$ = (selector, root) => Array.prototype.slice.call((root || document).querySelectorAll(selector));

function t(key, vars) {
  const dict = I18N[state.lang] || I18N.en;
  let value = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : I18N.en[key];
  if (value === undefined) value = key;
  if (vars) {
    Object.keys(vars).forEach(function (name) {
      value = value.replace(new RegExp('\\{' + name + '\\}', 'g'), String(vars[name]));
    });
  }
  return value;
}

function esc(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function icon(name, extraClass) {
  return '<svg class="icon' + (extraClass ? ' ' + extraClass : '') + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
}

function normalizeId(value) {
  return String(value || '').trim().toUpperCase();
}

function isApiConfigured() {
  return /^https?:\/\//i.test(API_URL) && API_URL.indexOf('PASTE_YOUR') === -1;
}

function locale() {
  return state.lang === 'ms' ? 'ms-MY' : 'en-MY';
}

function serverNow() {
  return new Date(Date.now() + state.serverOffsetMs);
}

function syncServerNow(iso) {
  const ms = Date.parse(iso || '');
  if (!isNaN(ms)) state.serverOffsetMs = ms - Date.now();
}

function todayKeyKL(date) {
  const d = date || serverNow();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(d);
  const pick = function (type) {
    for (let i = 0; i < parts.length; i++) if (parts[i].type === type) return parts[i].value;
    return '';
  };
  return pick('year') + '-' + pick('month') + '-' + pick('day');
}

function parseDateValue(value) {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const s = String(value);
  // Date-only keys are treated as midday Malaysia time to avoid day shifts.
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T12:00:00+08:00') : new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function fmtTime(value) {
  const d = parseDateValue(value);
  if (!d) return '—';
  return new Intl.DateTimeFormat(locale(), { timeZone: TIME_ZONE, hour: 'numeric', minute: '2-digit' }).format(d);
}

function fmtClock(value) {
  const d = parseDateValue(value) || serverNow();
  return new Intl.DateTimeFormat(locale(), {
    timeZone: TIME_ZONE, hour: 'numeric', minute: '2-digit', second: '2-digit'
  }).format(d);
}

function fmtDate(value, options) {
  const d = parseDateValue(value);
  if (!d) return '—';
  return new Intl.DateTimeFormat(locale(), Object.assign({ timeZone: TIME_ZONE }, options || {
    day: 'numeric', month: 'short', year: 'numeric'
  })).format(d);
}

function fmtDateLong(value) {
  return fmtDate(value, { timeZone: TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function fmtDateTime(value) {
  const d = parseDateValue(value);
  if (!d) return '—';
  return fmtDate(value, { day: 'numeric', month: 'short', year: 'numeric' }) + ', ' + fmtTime(value);
}

function fmtMonth(monthKey) {
  const d = parseDateValue(String(monthKey || '') + '-15');
  if (!d) return String(monthKey || '');
  return new Intl.DateTimeFormat(locale(), { timeZone: TIME_ZONE, month: 'long', year: 'numeric' }).format(d);
}

function fmtNumber(value) {
  const n = Number(value);
  if (!isFinite(n)) return '0';
  return String(Math.round(n * 100) / 100);
}

function fmtHours(value) {
  return fmtNumber(value) + ' ' + t('unitHours');
}

function fmtMoney(value) {
  const n = Number(value);
  const safe = isFinite(n) ? n : 0;
  return 'RM ' + new Intl.NumberFormat(locale(), {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  }).format(safe);
}

function fmtBytes(size) {
  const n = Math.max(0, Number(size) || 0);
  if (n >= 1024 * 1024) return (Math.round(n / 104857.6) / 10) + ' MB';
  return Math.max(1, Math.round(n / 1024)) + ' KB';
}

function fmtDuration(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return m + ' ' + t('unitMin');
  if (m === 0) return h + ' ' + t('unitHr');
  return h + ' ' + t('unitHr') + ' ' + m + ' ' + t('unitMin');
}

function elapsedMinutes(iso) {
  const d = parseDateValue(iso);
  if (!d) return 0;
  return Math.max(0, Math.round((serverNow().getTime() - d.getTime()) / 60000));
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function firstName(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  return parts.length ? parts[0] : '';
}

function greetingKey() {
  const hour = parseInt(new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE, hour: 'numeric', hour12: false
  }).format(serverNow()), 10);
  if (hour < 12) return 'greetMorning';
  if (hour < 15) return 'greetAfternoon';
  if (hour < 19) return 'greetEvening';
  return 'greetNight';
}

function roleLabel(role) {
  if (role === 'Admin') return t('roleAdmin');
  if (role === 'Manager') return t('roleManager');
  return t('roleStaff');
}

function isManager() {
  return !!state.user && (state.user.role === 'Manager' || state.user.role === 'Admin');
}

function isAdmin() {
  return !!state.user && state.user.role === 'Admin';
}

/* ------------------------------ Phase 2 helpers ------------------------------ */

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAY_TYPE_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const CLAIM_CATEGORIES = ['Mileage', 'Parking', 'Toll', 'Material', 'Meal', 'Others'];
const LEAVE_TYPES = ['Annual', 'Medical', 'Personal', 'Maternity/Paternity', 'Others'];
const BALANCE_LEAVE_TYPES = ['Annual', 'Medical'];

function currentMonthKey() {
  return todayKeyKL(serverNow()).slice(0, 7);
}

function resolveMonth(value) {
  return MONTH_RE.test(String(value || '')) ? value : currentMonthKey();
}

function shiftMonth(month, delta) {
  const parts = resolveMonth(month).split('-');
  let y = Number(parts[0]);
  let m = Number(parts[1]) + (Number(delta) || 0);
  while (m < 1) { m += 12; y--; }
  while (m > 12) { m -= 12; y++; }
  return y + '-' + String(m).padStart(2, '0');
}

function monthFirstDay(month) {
  return resolveMonth(month) + '-01';
}

function monthLastDay(month) {
  const parts = resolveMonth(month).split('-');
  const last = new Date(Date.UTC(Number(parts[0]), Number(parts[1]), 0)).getUTCDate();
  return resolveMonth(month) + '-' + String(last).padStart(2, '0');
}

function dateKeyMs(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function leaveDaysBetween(from, to) {
  const a = dateKeyMs(from);
  const b = dateKeyMs(to);
  if (!isFinite(a) || !isFinite(b) || b < a) return 0;
  return Math.round((b - a) / 86400000) + 1;
}

// Mirrors Code.gs computeOTHours_: overnight shifts wrap past midnight.
function computeHoursClient(start, end) {
  if (!DAY_TYPE_RE.test(String(start || '')) || !DAY_TYPE_RE.test(String(end || ''))) return 0;
  const s = String(start).split(':');
  const e = String(end).split(':');
  const startMin = Number(s[0]) * 60 + Number(s[1]);
  const endMin = Number(e[0]) * 60 + Number(e[1]);
  if (startMin === endMin) return 0;
  let diff = endMin - startMin;
  if (diff < 0) diff += 24 * 60;
  return Math.round((diff / 60) * 100) / 100;
}

function weekdayShortOf(dateKey) {
  const d = parseDateValue(dateKey);
  if (!d) return '';
  return new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, weekday: 'short' }).format(d);
}

function defaultDayTypeFor(dateKey) {
  const wd = weekdayShortOf(dateKey);
  return (wd === 'Fri' || wd === 'Sat') ? 'Rest' : 'Normal';
}

function claimCategoryLabel(category) {
  for (let i = 0; i < CLAIM_CATEGORIES.length; i++) {
    if (CLAIM_CATEGORIES[i] === category) return t('claim' + CLAIM_CATEGORIES[i]);
  }
  return String(category || '');
}

function leaveTypeLabel(type) {
  if (type === 'Annual') return t('leaveTypeAnnual');
  if (type === 'Medical') return t('leaveTypeMedical');
  if (type === 'Personal') return t('leaveTypePersonal');
  if (type === 'Maternity/Paternity') return t('leaveTypeMaternity');
  if (type === 'Others') return t('leaveTypeOthers');
  return String(type || '');
}

function dayTypeLabel(type) {
  if (type === 'Rest') return t('otDayRest');
  if (type === 'Public') return t('otDayPublic');
  return t('otDayNormal');
}

const STATUS_META = {
  Draft: { key: 'statusDraft', cls: 'badge-muted' },
  Submitted: { key: 'statusSubmitted', cls: 'badge-pending' },
  Approved: { key: 'statusApproved', cls: 'badge-approved' },
  Rejected: { key: 'statusRejected', cls: 'badge-rejected' },
  Cancelled: { key: 'statusCancelled', cls: 'badge-muted' },
  Open: { key: 'statusOpenRecord', cls: 'badge-open' },
  Closed: { key: 'statusClosedRecord', cls: 'badge-approved' }
};

function statusText(status) {
  const meta = STATUS_META[status];
  return meta ? t(meta.key) : String(status || '');
}

function statusBadgeHtml(status) {
  const meta = STATUS_META[status] || { cls: 'badge-muted' };
  return '<span class="badge ' + meta.cls + '">' + esc(statusText(status)) + '</span>';
}

function monthNavHtml(target, month) {
  return '<div class="month-nav">' +
    '<button type="button" class="month-btn" data-action="month-step" data-target="' + esc(target) + '" data-step="-1" aria-label="' + esc(t('monthPrev')) + '">' + icon('chevron-left') + '</button>' +
    '<span class="month-label">' + esc(fmtMonth(month)) + '</span>' +
    '<button type="button" class="month-btn" data-action="month-step" data-target="' + esc(target) + '" data-step="1" aria-label="' + esc(t('monthNext')) + '">' + icon('chevron-right') + '</button>' +
  '</div>';
}

function statTileHtml(label, value, extraClass) {
  return '<div class="stat-tile' + (extraClass ? ' ' + extraClass : '') + '"><span>' + esc(label) + '</span><strong>' + esc(value) + '</strong></div>';
}

/* --------------------------------------------------------------------------
   4. API CLIENT
   Uses text/plain POST so Apps Script needs no CORS preflight.
   Never reports success unless the server returned { ok: true }.
   -------------------------------------------------------------------------- */
class ApiError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = 'ApiError';
    this.code = code || 'SERVER_ERROR';
  }
}

const ERROR_KEYS = {
  INVALID_CREDENTIALS: 'errInvalidCredentials',
  ACCOUNT_DISABLED: 'errAccountDisabled',
  AUTH_REQUIRED: 'errSessionExpired',
  FORBIDDEN: 'errForbidden',
  VALIDATION: 'errValidation',
  ALREADY_CLOCKED_IN: 'errAlreadyClockedIn',
  NOT_CLOCKED_IN: 'errNotClockedIn',
  ALREADY_REVIEWED: 'errAlreadyReviewed',
  CANNOT_REVIEW_OWN: 'errCannotReviewOwn',
  DUPLICATE_STAFF_ID: 'errDuplicateStaffId',
  SELF_LOCKOUT: 'errSelfLockout',
  LAST_ADMIN: 'errLastAdmin',
  NOT_FOUND: 'errNotFound',
  BUSY: 'errBusy',
  NOT_CONFIGURED: 'errNotConfigured',
  NETWORK: 'errNetwork',
  BAD_RESPONSE: 'errBadResponse',
  SERVER_ERROR: 'errServer',
  LOCKED: 'errLocked',
  LEAVE_OVERLAP: 'errLeaveOverlap',
  INSUFFICIENT_BALANCE: 'errInsufficientBalance'
};

function errorText(err) {
  const code = err && err.code ? err.code : 'SERVER_ERROR';
  const key = ERROR_KEYS[code];
  if (key) return t(key);
  if (err && err.message) return err.message;
  return t('errServer');
}

async function api(action, payload, options) {
  const opts = options || {};
  if (!isApiConfigured()) {
    throw new ApiError('NOT_CONFIGURED', 'API URL is not configured.');
  }
  const body = Object.assign({ action: action }, payload || {});
  if (state.token && action !== 'login' && !opts.noToken) body.token = state.token;

  let response;
  try {
    response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow',
      cache: 'no-store'
    });
  } catch (networkErr) {
    throw new ApiError('NETWORK', 'Network request failed.');
  }

  let data = null;
  try {
    const text = await response.text();
    data = text ? JSON.parse(text) : null;
  } catch (parseErr) {
    data = null;
  }

  if (!data || typeof data !== 'object') {
    throw new ApiError('BAD_RESPONSE', 'Unexpected server response.');
  }
  if (data.serverNow) syncServerNow(data.serverNow);
  if (!response.ok || data.ok !== true) {
    const code = data.code || 'SERVER_ERROR';
    const err = new ApiError(code, data.message || '');
    if (!opts.silentAuth && state.token && action !== 'login' &&
        (code === 'AUTH_REQUIRED' || code === 'ACCOUNT_DISABLED')) {
      endSession(code);
    }
    throw err;
  }
  return data;
}

/* --------------------------------------------------------------------------
   5. SESSION, LANGUAGE, LOGIN UI
   -------------------------------------------------------------------------- */
function readStoredToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
}
function storeToken(token) {
  try { localStorage.setItem(TOKEN_KEY, token); } catch (e) { /* storage may be unavailable */ }
}
function removeStoredToken() {
  try { localStorage.removeItem(TOKEN_KEY); } catch (e) { /* ignore */ }
}
function loadStoredLanguage() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'en' || saved === 'ms') state.lang = saved;
  } catch (e) { /* ignore */ }
  document.documentElement.lang = state.lang === 'ms' ? 'ms' : 'en';
}
function storeLanguage() {
  try { localStorage.setItem(LANG_KEY, state.lang); } catch (e) { /* ignore */ }
}

function applyI18n(root) {
  const scope = root || document;
  $$('[data-i18n]', scope).forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
  $$('[data-i18n-placeholder]', scope).forEach(function (el) {
    el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
  });
  $$('[data-i18n-aria]', scope).forEach(function (el) {
    el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
  });
  updateLanguageButtons();
}

function updateLanguageButtons() {
  $$('[data-set-lang]').forEach(function (btn) {
    const active = btn.getAttribute('data-set-lang') === state.lang;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function setLanguage(lang) {
  if (lang !== 'en' && lang !== 'ms') return;
  state.lang = lang;
  storeLanguage();
  document.documentElement.lang = lang === 'ms' ? 'ms' : 'en';
  applyI18n();
  if (!state.token) {
    // Keep any visible login error (wrong PIN, expired session) and re-translate it.
    if (state.loginErrorKey) showLoginError(t(state.loginErrorKey));
    setLoginBusy(state.loginBusy);
    const pinInput = $('#login-pin');
    updatePinToggleUI(!!pinInput && pinInput.type === 'text');
    return;
  }
  renderCurrentView();
  if (state.sheetOpen) openSettingsSheet();
}

function setAuthVisible(visible) {
  $('#auth-screen').hidden = !visible;
  $('#app-shell').hidden = visible;
  document.title = 'KipKul Staff';
  if (visible) {
    updateConfigWarning();
    applyI18n($('#auth-screen'));
    window.scrollTo(0, 0);
  }
}

function updateConfigWarning() {
  const warning = $('#config-warning');
  if (warning) warning.hidden = isApiConfigured();
}

function showLoginError(message) {
  const box = $('#login-error');
  if (!box) return;
  if (!message) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  box.hidden = false;
  box.innerHTML = icon('alert') + '<span>' + esc(message) + '</span>';
}

function clearLoginError() {
  showLoginErrorKey('');
}

function showLoginErrorKey(key) {
  state.loginErrorKey = key || '';
  showLoginError(key ? t(key) : '');
}

function setLoginBusy(busy) {
  state.loginBusy = !!busy;
  const btn = $('#login-submit');
  if (!btn) return;
  btn.disabled = !!busy;
  btn.classList.toggle('is-busy', !!busy);
  btn.innerHTML = busy
    ? '<span class="spinner"></span><span>' + esc(t('loggingIn')) + '</span>'
    : '<span class="btn-label">' + esc(t('loginButton')) + '</span>';
}

function setButtonBusy(button, busy, busyText) {
  if (!button) return;
  if (busy) {
    if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
    button.disabled = true;
    button.classList.add('is-busy');
    button.innerHTML = '<span class="spinner"></span><span>' + esc(busyText || t('saving')) + '</span>';
  } else {
    button.disabled = false;
    button.classList.remove('is-busy');
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      delete button.dataset.originalHtml;
    }
  }
}

function clearSessionState() {
  state.token = null;
  state.user = null;
  state.home = null;
  state.homeStale = false;
  state.attendance = null;
  state.overtime = null;
  state.attendanceMonth = '';
  state.otTarget = '';
  state.claims = null;
  state.claimsMonth = '';
  state.claimsSubTab = 'petty';
  state.highlightLedger = '';
  state.leave = null;
  state.staffList = null;
  state.loadSeq++;
  state.staffSeq++;
  removeStoredToken();
  stopClockTicker();
  closeSheet(true);
  closePrintView();
  setLoginBusy(false);
}

function showAuthScreen() {
  setAuthVisible(true);
}

function endSession(code) {
  clearSessionState();
  showAuthScreen();
  clearLoginError();
  showLoginErrorKey(code === 'ACCOUNT_DISABLED' ? 'errAccountDisabled' : 'errSessionExpired');
  const firstField = $('#login-staff-id');
  if (firstField && document.activeElement !== firstField) firstField.focus({ preventScroll: true });
}

function enterApp(homeData) {
  state.user = homeData.user || state.user;
  state.home = homeData;
  state.homeStale = false;
  state.tab = 'home';
  state.attendanceMonth = currentMonthKey();
  state.claimsMonth = currentMonthKey();
  state.claimsSubTab = 'petty';
  state.otTarget = '';
  setAuthVisible(false);
  applyI18n();
  setActiveTab('home');
  renderUserChrome();
  renderHome(homeData);
  startClockTicker();
  window.scrollTo(0, 0);
}

async function handleLoginSubmit(event) {
  event.preventDefault();
  if ($('#login-submit').disabled) return;
  const staffId = normalizeId($('#login-staff-id').value);
  const pin = String($('#login-pin').value || '').trim();

  if (!staffId) {
    showLoginErrorKey('errLoginStaffId');
    $('#login-staff-id').focus();
    return;
  }
  if (!/^\d{4,8}$/.test(pin)) {
    showLoginErrorKey('errLoginPin');
    $('#login-pin').focus();
    return;
  }

  clearLoginError();
  setLoginBusy(true);
  try {
    const res = await api('login', { staffId: staffId, pin: pin }, { noToken: true, silentAuth: true });
    state.token = res.token;
    state.user = res.user;
    storeToken(res.token);
    const home = await api('getHome', {}, { silentAuth: true });
    setLoginBusy(false);
    $('#login-form').reset();
    $('#login-pin').type = 'password';
    updatePinToggleUI(false);
    enterApp(home);
  } catch (err) {
    state.token = null;
    removeStoredToken();
    setLoginBusy(false);
    state.loginErrorKey = ERROR_KEYS[err && err.code] || '';
    showLoginError(errorText(err));
  }
}

function updatePinToggleUI(visible) {
  const btn = $('#toggle-pin');
  if (!btn) return;
  const use = btn.querySelector('use');
  if (use) use.setAttribute('href', visible ? '#i-eye-off' : '#i-eye');
  btn.setAttribute('aria-pressed', visible ? 'true' : 'false');
  btn.setAttribute('aria-label', visible ? t('hidePin') : t('showPin'));
}

/* --------------------------------------------------------------------------
   6. NAVIGATION + VIEW LOADING
   -------------------------------------------------------------------------- */
function setActiveTab(tab) {
  state.tab = tab;
  $$('.nav-item').forEach(function (btn) {
    const active = btn.getAttribute('data-tab') === tab;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
}

function loadingView() {
  return '<div class="view view-loader" role="status" aria-live="polite">' +
    '<div class="loader-card"><span class="spinner spinner-lg"></span><span>' + esc(t('loading')) + '</span></div></div>';
}

function errorView(message) {
  return '<div class="view"><div class="card view-error">' +
    '<div class="empty-icon">' + icon('alert') + '</div>' +
    '<h2 class="empty-title">' + esc(t('loadErrorTitle')) + '</h2>' +
    '<p class="empty-text">' + esc(message) + '</p>' +
    '<button type="button" class="btn btn-primary" data-action="retry-view">' + icon('refresh') +
    '<span>' + esc(t('retry')) + '</span></button></div></div>';
}

function hasCachedTab(tab) {
  if (tab === 'home') return !!state.home && !state.homeStale;
  if (tab === 'attendance') return !!(state.attendance && state.overtime);
  if (tab === 'claims') return !!state.claims;
  if (tab === 'leave') return !!state.leave;
  return false;
}

function emptyCard(iconName, title, text, extraHtml) {
  return '<div class="card empty-card">' +
    '<div class="empty-icon">' + icon(iconName) + '</div>' +
    '<h3 class="empty-title">' + esc(title) + '</h3>' +
    '<p class="empty-text">' + esc(text) + '</p>' +
    (extraHtml || '') + '</div>';
}

async function fetchAttendanceData(month, targetStaffId) {
  const otPayload = { month: month };
  if (targetStaffId) otPayload.staffId = targetStaffId;
  const results = await Promise.all([api('getAttendance'), api('getOvertime', otPayload)]);
  return { attendance: results[0], overtime: results[1] };
}

async function loadTab(tab, options) {
  if (!state.token) return;
  const opts = options || {};
  const soft = !!opts.soft;
  const seq = ++state.loadSeq;
  setActiveTab(tab);
  const main = $('#main-content');
  const refreshBtn = $('#btn-refresh');

  if (tab !== 'attendance') state.otTarget = '';
  if (tab === 'attendance') state.attendanceMonth = resolveMonth(state.attendanceMonth);
  if (tab === 'claims') state.claimsMonth = resolveMonth(state.claimsMonth);

  const hasCache = soft && hasCachedTab(tab);
  if (!hasCache) main.innerHTML = loadingView();
  if (refreshBtn) refreshBtn.classList.add('is-spinning');

  try {
    let data;
    if (tab === 'home') {
      data = { home: await api('getHome') };
    } else if (tab === 'attendance') {
      data = await fetchAttendanceData(state.attendanceMonth, state.otTarget);
    } else if (tab === 'claims') {
      const month = state.claimsMonth;
      data = { month: month, claims: await api('getClaims', { month: month }) };
    } else if (tab === 'leave') {
      data = { leave: await api('getLeave') };
    } else {
      return;
    }
    if (seq !== state.loadSeq || state.tab !== tab || !state.token) return;
    if (refreshBtn) refreshBtn.classList.remove('is-spinning');
    applyTabData(tab, data);
    renderTab(tab);
    if (!hasCache) window.scrollTo(0, 0);
  } catch (err) {
    if (seq !== state.loadSeq || state.tab !== tab) return;
    if (refreshBtn) refreshBtn.classList.remove('is-spinning');
    if (!state.token) return;
    if (hasCache) {
      toast(errorText(err), 'error');
    } else {
      main.innerHTML = errorView(errorText(err));
    }
  }
}

function applyTabData(tab, data) {
  if (tab === 'home') {
    state.home = data.home;
    state.homeStale = false;
    if (data.home.user) state.user = data.home.user;
  } else if (tab === 'attendance') {
    state.attendance = data.attendance;
    state.overtime = data.overtime;
    state.attendanceMonth = resolveMonth(data.overtime.month || state.attendanceMonth);
    if (data.attendance.user) state.user = data.attendance.user;
  } else if (tab === 'claims') {
    state.claims = data.claims;
    state.claimsMonth = resolveMonth(data.claims.month || data.month);
  } else if (tab === 'leave') {
    state.leave = data.leave;
  }
}

function renderTab(tab) {
  if (tab === 'home' && state.home) renderHome(state.home);
  else if (tab === 'attendance' && state.attendance && state.overtime) renderAttendance();
  else if (tab === 'claims' && state.claims) renderClaims();
  else if (tab === 'leave' && state.leave) renderLeave();
  else loadTab(tab, { soft: false });
}

function renderCurrentView() {
  if (!state.token) return;
  if (hasCachedTab(state.tab)) {
    renderTab(state.tab);
    renderUserChrome();
  } else {
    loadTab(state.tab, { soft: false });
  }
}

// Soft refresh of only the overtime payload; the rest of the Attendance view stays put.
async function refreshOvertime(month, targetStaffId) {
  if (!state.token) return;
  const seq = ++state.loadSeq;
  const wantedMonth = resolveMonth(month);
  const target = targetStaffId || '';
  const otPayload = { month: wantedMonth };
  if (target) otPayload.staffId = target;
  try {
    const ot = await api('getOvertime', otPayload);
    if (seq !== state.loadSeq || state.tab !== 'attendance' || !state.token) return;
    state.overtime = ot;
    state.attendanceMonth = resolveMonth(ot.month || wantedMonth);
    renderAttendance();
  } catch (err) {
    if (seq !== state.loadSeq || !state.token) return;
    toast(errorText(err), 'error');
    if (state.tab === 'attendance') renderAttendance();
  }
}

// Refresh Claims for the selected month (after adding entries, submitting, reviewing).
async function refreshClaims(showLoader) {
  if (!state.token) return;
  const seq = ++state.loadSeq;
  const month = resolveMonth(state.claimsMonth);
  const main = $('#main-content');
  if (showLoader && main) main.innerHTML = loadingView();
  try {
    const data = await api('getClaims', { month: month });
    if (seq !== state.loadSeq || state.tab !== 'claims' || !state.token) return;
    state.claims = data;
    state.claimsMonth = resolveMonth(data.month || month);
    renderClaims();
  } catch (err) {
    if (seq !== state.loadSeq || !state.token) return;
    if (showLoader && main && state.tab === 'claims') main.innerHTML = errorView(errorText(err));
    else toast(errorText(err), 'error');
  }
}

// Refresh Leave after applying, cancelling, recording or changing language.
async function refreshLeave() {
  if (!state.token) return;
  const seq = ++state.loadSeq;
  try {
    const data = await api('getLeave');
    if (seq !== state.loadSeq || state.tab !== 'leave' || !state.token) return;
    state.leave = data;
    renderLeave();
  } catch (err) {
    if (seq !== state.loadSeq || !state.token) return;
    toast(errorText(err), 'error');
  }
}

function invalidateHome() {
  state.homeStale = true;
}

// After HR acts on a record that may be visible on Home and/or its own tab.
function afterQueueReview(kind) {
  if (kind === 'leave') state.leave = null;
  else state.claims = null;
  if (state.tab === 'home') {
    loadTab('home', { soft: !!state.home && !state.homeStale });
    return;
  }
  invalidateHome();
  if (state.tab === 'claims') refreshClaims(false);
  else if (state.tab === 'leave') loadTab('leave', { soft: false });
}

// Busy guard for plain buttons that trigger async work.
async function withActionBusy(el, fn) {
  if (!el || el.disabled) return;
  el.disabled = true;
  try {
    await fn();
  } catch (err) {
    if (state.token) toast(errorText(err), 'error');
  } finally {
    if (el && document.body.contains(el)) el.disabled = false;
  }
}

function renderUserChrome() {
  const chip = $('#topbar-role');
  if (chip && state.user) {
    chip.textContent = roleLabel(state.user.role);
    chip.className = 'role-chip' + (state.user.role === 'Manager' ? ' role-manager' : state.user.role === 'Admin' ? ' role-admin' : '');
  }
  updateHomeBadge();
}

function updateHomeBadge() {
  const badge = $('#nav-badge-home');
  if (!badge) return;
  const count = isManager() && state.home && state.home.pendingApprovals ? state.home.pendingApprovals.length : 0;
  badge.hidden = count === 0;
  badge.textContent = count > 99 ? '99+' : String(count);
}

/* --------------------------------------------------------------------------
   7. HOME VIEW
   -------------------------------------------------------------------------- */
function liveElapsedHtml(iso, tag, className) {
  const cls = className ? ' class="' + esc(className) + '"' : '';
  return '<' + tag + cls + ' data-live-elapsed="' + esc(iso) + '">' + esc(fmtDuration(elapsedMinutes(iso))) + '</' + tag + '>';
}

function pendingItemHtml(item) {
  if (item.kind === 'claim') {
    return '<article class="item-card">' +
      '<div class="item-icon">' + icon('receipt') + '</div>' +
      '<div class="item-main">' +
        '<div class="item-title-row"><h3 class="item-title">' +
          esc(t('homeClaimItemTitle', { amount: fmtMoney(item.amount) })) + '</h3>' +
          statusBadgeHtml(item.status) + '</div>' +
        '<p class="item-sub">' + esc(claimCategoryLabel(item.category)) + ' · ' + esc(fmtDate(item.date)) + '</p>' +
        '<p class="item-reason">' + esc(item.description) + '</p>' +
      '</div></article>';
  }
  return '<article class="item-card">' +
    '<div class="item-icon">' + icon('calendar') + '</div>' +
    '<div class="item-main">' +
      '<div class="item-title-row"><h3 class="item-title">' +
        esc(t('homeLeaveItemTitle', { type: leaveTypeLabel(item.leaveType), days: fmtNumber(item.days) + ' ' + t('leaveDays') })) + '</h3>' +
        statusBadgeHtml(item.status) + '</div>' +
      '<p class="item-sub">' + esc(fmtDate(item.dateFrom)) + ' – ' + esc(fmtDate(item.dateTo)) + '</p>' +
      '<p class="item-reason">' + esc(item.reason) + '</p>' +
    '</div></article>';
}

function approvalCardHtml(item) {
  if (item.kind === 'claim') {
    return '<article class="card approval-card">' +
      '<div class="approval-head">' +
        '<div class="avatar">' + esc(initials(item.staffName || item.staffId)) + '</div>' +
        '<div class="approval-who"><h3>' + esc(item.staffName || item.staffId) + '</h3>' +
        '<p>' + esc(item.staffId) + ' · ' + esc(t('pendingClaimLabel')) + '</p></div>' +
        '<span class="badge badge-pending">' + esc(statusText('Submitted')) + '</span>' +
      '</div>' +
      '<div class="approval-meta">' +
        '<span class="meta-pill">' + icon('receipt') + esc(fmtMoney(item.amount)) + '</span>' +
        '<span class="meta-pill">' + icon('clipboard') + esc(claimCategoryLabel(item.category)) + '</span>' +
        '<span class="meta-pill">' + icon('calendar') + esc(fmtDate(item.date)) + '</span>' +
      '</div>' +
      '<p class="approval-reason"><strong>' + esc(t('claimDesc')) + '</strong>' + esc(item.description) + '</p>' +
      '<div class="btn-row">' +
        '<button type="button" class="btn btn-danger-soft" data-action="claim-review" data-id="' + esc(item.id) + '" data-decision="Rejected">' +
          icon('x') + '<span>' + esc(t('claimReject')) + '</span></button>' +
        '<button type="button" class="btn btn-primary" data-action="claim-review" data-id="' + esc(item.id) + '" data-decision="Approved">' +
          icon('check') + '<span>' + esc(t('claimApprove')) + '</span></button>' +
      '</div></article>';
  }
  if (item.kind === 'pettycash') {
    return '<article class="card approval-card">' +
      '<div class="approval-head">' +
        '<div class="avatar">' + icon('wallet') + '</div>' +
        '<div class="approval-who"><h3>' + esc(item.area) + '</h3>' +
        '<p>' + esc(t('homePettyItemTitle', { area: fmtMonth(item.month) })) + ' · ' + esc(item.submittedByName || item.submittedBy || '') + '</p></div>' +
        '<span class="badge badge-pending">' + esc(statusText('Submitted')) + '</span>' +
      '</div>' +
      '<div class="approval-meta">' +
        '<span class="meta-pill">' + icon('arrow-right') + esc(t('pettyTotalIn')) + ' ' + esc(fmtMoney(item.totalIn)) + '</span>' +
        '<span class="meta-pill">' + icon('receipt') + esc(t('pettyTotalOut')) + ' ' + esc(fmtMoney(item.totalOut)) + '</span>' +
        '<span class="meta-pill">' + icon('wallet') + esc(t('pettyBalance')) + ' ' + esc(fmtMoney(item.balance)) + '</span>' +
        '<span class="meta-pill">' + icon('clipboard') + esc(t('pettyEntryCount', { count: item.entryCount })) + '</span>' +
      '</div>' +
      '<div class="btn-row">' +
        '<button type="button" class="btn btn-secondary" data-action="open-petty-ledger" data-id="' + esc(item.id) + '" data-month="' + esc(item.month) + '">' +
          icon('eye') + '<span>' + esc(t('openPettyCash')) + '</span></button>' +
        '<button type="button" class="btn btn-primary" data-action="petty-receive" data-ledger-id="' + esc(item.id) + '">' +
          icon('check') + '<span>' + esc(t('pettyReceive')) + '</span></button>' +
      '</div></article>';
  }
  return '<article class="card approval-card">' +
    '<div class="approval-head">' +
      '<div class="avatar">' + esc(initials(item.staffName || item.staffId)) + '</div>' +
      '<div class="approval-who"><h3>' + esc(item.staffName || item.staffId) + '</h3>' +
      '<p>' + esc(item.staffId) + ' · ' + esc(t('pendingLeaveLabel')) + '</p></div>' +
      '<span class="badge badge-pending">' + esc(statusText('Submitted')) + '</span>' +
    '</div>' +
    '<div class="approval-meta">' +
      '<span class="meta-pill">' + icon('calendar') + esc(leaveTypeLabel(item.leaveType)) + '</span>' +
      '<span class="meta-pill">' + icon('clock') + esc(fmtNumber(item.days) + ' ' + t('leaveDays')) + '</span>' +
      '<span class="meta-pill">' + icon('clipboard') + esc(fmtDate(item.dateFrom)) + ' – ' + esc(fmtDate(item.dateTo)) + '</span>' +
    '</div>' +
    '<p class="approval-reason"><strong>' + esc(t('reasonLabel')) + '</strong>' + esc(item.reason) + '</p>' +
    '<div class="btn-row">' +
      '<button type="button" class="btn btn-danger-soft" data-action="leave-review" data-leave-id="' + esc(item.id) + '" data-decision="Rejected">' +
        icon('x') + '<span>' + esc(t('leaveReject')) + '</span></button>' +
      '<button type="button" class="btn btn-primary" data-action="leave-review" data-leave-id="' + esc(item.id) + '" data-decision="Approved">' +
        icon('check') + '<span>' + esc(t('leaveApprove')) + '</span></button>' +
    '</div></article>';
}

function renderHome(data) {
  const main = $('#main-content');
  state.home = data;
  state.homeStale = false;
  if (data.user) state.user = data.user;
  renderUserChrome();

  const user = state.user || data.user || { name: '', role: 'Staff' };
  const today = data.today || { status: 'none', record: null };
  const rec = today.record;
  const status = today.status;
  const pending = data.pendingOwn || [];
  const approvals = data.pendingApprovals || [];

  let titleKey = 'statusTitleNone';
  let sub = t('statusSubNone');
  let statusKey = 'statusNone';
  let heroIcon = 'clock';
  let actionKey = 'goClockIn';
  if (status === 'open' && rec) {
    titleKey = 'statusTitleOpen';
    sub = t('statusSubOpen', { time: fmtTime(rec.clockInAt), job: rec.clockInJob || '—' });
    statusKey = 'statusOpen';
    heroIcon = 'log-in';
    actionKey = 'goClockOut';
  } else if (status === 'closed' && rec) {
    titleKey = 'statusTitleClosed';
    sub = t('statusSubClosed', {
      in: fmtTime(rec.clockInAt),
      out: rec.clockOutAt ? fmtTime(rec.clockOutAt) : '—',
      job: rec.clockOutJob || rec.clockInJob || '—'
    });
    statusKey = 'statusClosed';
    heroIcon = 'check-circle';
    actionKey = 'viewAttendance';
  }

  const clockInText = rec ? esc(fmtTime(rec.clockInAt)) : '—';
  const clockOutText = rec && rec.clockOutAt ? esc(fmtTime(rec.clockOutAt)) : '—';
  const workedHtml = !rec ? '—' : status === 'open'
    ? liveElapsedHtml(rec.clockInAt, 'strong')
    : esc(fmtDuration(rec.minutesWorked));

  const pendingHtml = pending.length
    ? '<div class="list-stack">' + pending.map(pendingItemHtml).join('') + '</div>'
    : emptyCard('check-circle', t('noPendingTitle'), t('noPendingText'));

  let approvalsHtml = '';
  if (isManager()) {
    approvalsHtml = '<section class="section">' +
      '<div class="section-head"><h2 class="section-title">' + esc(t('approvalsTitle')) + '</h2>' +
      '<span class="count-pill accent">' + esc(String(approvals.length)) + '</span></div>' +
      (approvals.length
        ? '<div class="list-stack">' + approvals.map(approvalCardHtml).join('') + '</div>'
        : emptyCard('shield', t('noApprovalsTitle'), t('noApprovalsText'))) +
      '</section>';
  }

  main.innerHTML = '<div class="view">' +
    '<div class="page-intro">' +
      '<p class="eyebrow">' + esc(fmtDateLong(todayKeyKL(serverNow()))) + '</p>' +
      '<h1>' + esc(t(greetingKey())) + ', ' + esc(firstName(user.name)) + '</h1>' +
    '</div>' +
    '<section class="hero-card status-hero">' +
      '<div class="hero-top"><span class="hero-label">' + esc(t('todayStatus')) + '</span>' +
      '<span class="hero-pill ' + esc(status) + '"><span class="dot"></span>' + esc(t(statusKey)) + '</span></div>' +
      '<div class="status-body">' +
        '<div class="status-icon">' + icon(heroIcon) + '</div>' +
        '<div class="status-copy"><h2 class="status-title">' + esc(t(titleKey)) + '</h2>' +
        '<p class="status-sub">' + esc(sub) + '</p></div>' +
      '</div>' +
      '<div class="hero-foot">' +
        '<div class="hero-stat"><span>' + esc(t('clockIn')) + '</span><strong>' + clockInText + '</strong></div>' +
        '<div class="hero-stat"><span>' + esc(t('clockOut')) + '</span><strong>' + clockOutText + '</strong></div>' +
        '<div class="hero-stat"><span>' + esc(t('worked')) + '</span>' + (rec && status === 'open' ? workedHtml : '<strong>' + workedHtml + '</strong>') + '</div>' +
      '</div>' +
      '<button type="button" class="btn btn-light btn-block" data-action="go-tab" data-tab="attendance">' +
        '<span>' + esc(t(actionKey)) + '</span>' + icon('arrow-right') + '</button>' +
    '</section>' +
    '<section class="section">' +
      '<div class="section-head"><h2 class="section-title">' + esc(t('pendingRequests')) + '</h2>' +
      '<span class="count-pill">' + esc(String(pending.length)) + '</span></div>' +
      pendingHtml +
    '</section>' +
    approvalsHtml +
    '</div>';
}

/* --------------------------------------------------------------------------
   8. ATTENDANCE VIEW + MONTHLY OT CLAIM
   -------------------------------------------------------------------------- */
function jobDatalistHtml(jobs) {
  const items = (jobs || []).map(function (job) {
    return '<option value="' + esc(job) + '"></option>';
  }).join('');
  return '<datalist id="job-suggestions">' + items + '</datalist>';
}

function otEntryRowHtml(entry, editable) {
  const meta = fmtDate(entry.date, { weekday: 'short', day: 'numeric', month: 'short' }) +
    ' · ' + entry.start + ' – ' + entry.end;
  return '<article class="ot-entry" data-entry-id="' + esc(entry.id) + '">' +
    '<div class="ot-entry-main">' +
      '<div class="ot-entry-top">' +
        '<strong class="ot-entry-hours">' + esc(fmtHours(entry.hours)) + '</strong>' +
        '<span class="day-chip day-' + esc(String(entry.dayType || 'Normal').toLowerCase()) + '">' + esc(dayTypeLabel(entry.dayType)) + '</span>' +
      '</div>' +
      '<p class="ot-entry-meta">' + esc(meta) + '</p>' +
      (entry.remarks ? '<p class="ot-entry-remark">' + esc(entry.remarks) + '</p>' : '') +
    '</div>' +
    (editable
      ? '<div class="row-actions">' +
          '<button type="button" class="icon-btn icon-btn-sm" data-action="ot-edit" data-entry-id="' + esc(entry.id) + '" aria-label="' + esc(t('edit')) + '">' + icon('edit') + '</button>' +
          '<button type="button" class="icon-btn icon-btn-sm danger" data-action="ot-delete" data-entry-id="' + esc(entry.id) + '" aria-label="' + esc(t('delete')) + '">' + icon('trash') + '</button>' +
        '</div>'
      : '') +
    '</article>';
}

function teamOtClaimHtml(claim) {
  return '<article class="team-claim">' +
    '<div class="team-claim-main">' +
      '<div class="team-claim-top"><h3 class="team-claim-name">' + esc(claim.staffName || claim.staffId) + '</h3>' + statusBadgeHtml(claim.status) + '</div>' +
      '<p class="team-claim-meta">' + esc(claim.staffId) + (claim.area ? ' · ' + esc(claim.area) : '') + '</p>' +
      '<p class="team-claim-totals">' + esc(t('otHrEntries', { count: claim.entryCount })) + ' · ' + esc(fmtHours(claim.totals ? claim.totals.total : 0)) + '</p>' +
    '</div>' +
    '<button type="button" class="btn btn-soft btn-sm" data-action="ot-view" data-staff-id="' + esc(claim.staffId) + '">' +
      icon('eye') + '<span>' + esc(t('otHrView')) + '</span></button>' +
  '</article>';
}

function renderAttendance() {
  const main = $('#main-content');
  const data = state.attendance;
  const ot = state.overtime;
  if (!main || !data || !ot) return;
  if (data.user) state.user = data.user;
  renderUserChrome();

  const today = data.today || { status: 'none', record: null };
  const rec = today.record;
  const status = today.status;

  let pillKey = 'statusNone';
  let stateIcon = 'info';
  let stateTitle = t('clockStateNoneTitle');
  let stateSub = t('clockStateNoneSub');
  if (status === 'open' && rec) {
    pillKey = 'statusOpen';
    stateIcon = 'log-in';
    stateTitle = t('clockStateOpenTitle', { time: fmtTime(rec.clockInAt) });
    stateSub = t('clockStateOpenSub', { job: rec.clockInJob || '—' });
  } else if (status === 'closed' && rec) {
    pillKey = 'statusClosed';
    stateIcon = 'check-circle';
    stateTitle = t('clockStateClosedTitle', { time: rec.clockOutAt ? fmtTime(rec.clockOutAt) : '—' });
    stateSub = t('clockStateClosedSub', {
      job: rec.clockOutJob || rec.clockInJob || '—',
      duration: fmtDuration(rec.minutesWorked)
    });
  }

  const inDisabled = status === 'open' ? ' disabled' : '';
  const outDisabled = status === 'open' ? '' : ' disabled';
  const inHtml = rec ? esc(fmtTime(rec.clockInAt)) : '—';
  const outHtml = rec && rec.clockOutAt ? esc(fmtTime(rec.clockOutAt)) : '—';
  let workedHtml = '—';
  if (rec && status === 'open') workedHtml = liveElapsedHtml(rec.clockInAt, 'strong');
  else if (rec) workedHtml = '<strong>' + esc(fmtDuration(rec.minutesWorked)) + '</strong>';

  const recent = data.recent || [];
  const recentHtml = recent.length
    ? '<div class="history-list">' + recent.map(function (r) {
        const job = r.clockOutJob || r.clockInJob || '—';
        const times = fmtTime(r.clockInAt) + ' – ' + (r.clockOutAt ? fmtTime(r.clockOutAt) : t('inProgress'));
        const side = r.status === 'open'
          ? liveElapsedHtml(r.clockInAt, 'span', 'history-hours') +
            '<span class="badge badge-open">' + esc(t('inProgress')) + '</span>'
          : '<span class="history-hours">' + esc(fmtDuration(r.minutesWorked)) + '</span>';
        return '<article class="history-item">' +
          '<div class="date-tile"><strong>' + esc(fmtDate(r.date, { day: 'numeric' })) + '</strong>' +
          '<span>' + esc(fmtDate(r.date, { month: 'short' })) + '</span></div>' +
          '<div class="history-main"><h3 class="history-title">' + esc(job) + '</h3>' +
          '<p class="history-sub">' + esc(times) + '</p></div>' +
          '<div class="history-side">' + side + '</div>' +
          '</article>';
      }).join('') + '</div>'
    : emptyCard('clock', t('noAttendanceTitle'), t('noAttendanceText'));

  /* ------------------------------ OT Claim section ------------------------------ */
  const myId = state.user ? normalizeId(state.user.staffId) : '';
  const otMonth = resolveMonth(ot.month || state.attendanceMonth);
  const viewingOther = !!ot.staffId && normalizeId(ot.staffId) !== myId;
  const targetName = ot.staffName || ot.staffId || '';
  const claim = ot.claim || null;
  const entries = ot.entries || [];
  const totals = ot.totals || { normal: 0, rest: 0, public: 0, total: 0 };
  const canEdit = !viewingOther && (!claim || claim.status === 'Draft');
  const draft = !viewingOther && !!claim && claim.status === 'Draft';
  const submitted = !viewingOther && !!claim && claim.status === 'Submitted';
  const area = claim && claim.area ? claim.area : '';

  let statusNoteHtml = '';
  if (viewingOther) {
    statusNoteHtml = '<p class="record-note">' + icon('info') + '<span>' + esc(t('otHrViewSub')) + '</span></p>';
  } else if (claim && claim.status === 'Submitted') {
    statusNoteHtml = '<p class="record-note warn">' + icon('clock') + '<span>' +
      esc(t('otSubmittedNote', { date: fmtDateTime(claim.submittedAt) })) + '</span></p>';
  } else if (claim) {
    statusNoteHtml = '<p class="record-note">' + icon('edit') + '<span>' + esc(t('otDraftNote')) + '</span></p>';
  } else {
    statusNoteHtml = '<p class="record-note">' + icon('info') + '<span>' + esc(t('otEmptyClaimNote')) + '</span></p>';
  }

  const entriesHtml = entries.length
    ? '<div class="ot-entry-list">' + entries.map(function (e) { return otEntryRowHtml(e, canEdit); }).join('') + '</div>'
    : '<div class="ot-empty">' + icon('clock') + '<strong>' + esc(t('otNoEntriesTitle')) + '</strong>' +
      '<span>' + esc(t('otNoEntriesText')) + '</span></div>';

  let otActions = '';
  if (canEdit) {
    otActions += '<button type="button" class="btn btn-primary btn-sm" data-action="ot-add">' + icon('plus') + '<span>' + esc(t('otAddEntry')) + '</span></button>';
  }
  if (draft && entries.length) {
    otActions += '<button type="button" class="btn btn-soft btn-sm" data-action="ot-submit">' + icon('check-circle') + '<span>' + esc(t('otSubmit')) + '</span></button>';
  }
  if (submitted) {
    otActions += '<button type="button" class="btn btn-soft btn-sm" data-action="ot-reopen">' + icon('refresh') + '<span>' + esc(t('otReopen')) + '</span></button>';
  }
  if (entries.length) {
    otActions += '<button type="button" class="btn btn-secondary btn-sm" data-action="ot-print">' + icon('printer') + '<span>' + esc(t('otPrint')) + '</span></button>';
  }

  const targetBanner = viewingOther
    ? '<div class="target-banner">' +
        '<div class="target-banner-main">' +
          '<div class="avatar">' + esc(initials(targetName)) + '</div>' +
          '<div class="target-banner-copy"><strong>' + esc(t('otHrViewTitle', { name: targetName })) + '</strong>' +
          '<span>' + esc(ot.staffId || '') + (area ? ' · ' + esc(area) : '') + '</span></div>' +
        '</div>' +
        '<button type="button" class="btn btn-soft btn-sm" data-action="ot-back">' + icon('chevron-left') + '<span>' + esc(t('otBackToMine')) + '</span></button>' +
      '</div>'
    : '';

  const teamClaims = (isManager() && !viewingOther) ? (ot.claimsList || []) : [];
  let teamHtml = '';
  if (isManager() && !viewingOther) {
    teamHtml = '<div class="team-block">' +
      '<div class="section-head"><h2 class="section-title">' + esc(t('otHrClaimsTitle', { month: fmtMonth(otMonth) })) + '</h2>' +
      '<span class="count-pill">' + esc(String(teamClaims.length)) + '</span></div>' +
      '<p class="section-caption">' + esc(t('otHrClaimsSub')) + '</p>' +
      (teamClaims.length
        ? '<div class="team-list">' + teamClaims.map(teamOtClaimHtml).join('') + '</div>'
        : emptyCard('clipboard', t('otHrNoClaims'), t('otHrClaimsSub'))) +
      '</div>';
  }

  main.innerHTML = '<div class="view">' +
    '<div class="page-intro">' +
      '<p class="eyebrow">' + esc(t('attendanceSub')) + '</p>' +
      '<h1>' + esc(t('attendanceTitle')) + '</h1>' +
    '</div>' +
    '<section class="hero-card clock-hero">' +
      '<div class="hero-top"><span class="hero-label">' + esc(t('serverTimeLabel')) + '</span>' +
      '<span class="hero-pill ' + esc(status) + '"><span class="dot"></span>' + esc(t(pillKey)) + '</span></div>' +
      '<div class="clock-time" id="server-clock">' + esc(fmtClock(serverNow())) + '</div>' +
      '<div class="clock-date" id="server-date">' + esc(fmtDateLong(serverNow())) + '</div>' +
      '<div class="clock-state">' + icon(stateIcon) + '<div><strong>' + esc(stateTitle) + '</strong>' +
      '<span>' + esc(stateSub) + '</span></div></div>' +
    '</section>' +
    '<section class="card punch-card">' +
      '<div class="punch-grid">' +
        '<button type="button" class="btn btn-primary btn-punch" data-action="punch" data-mode="in"' + inDisabled + '>' +
          icon('log-in') + '<span><strong>' + esc(t('clockIn')) + '</strong><small>' + esc(t('clockInHint')) + '</small></span></button>' +
        '<button type="button" class="btn btn-primary btn-punch" data-action="punch" data-mode="out"' + outDisabled + '>' +
          icon('log-out') + '<span><strong>' + esc(t('clockOut')) + '</strong><small>' + esc(t('clockOutHint')) + '</small></span></button>' +
      '</div>' +
      '<div class="punch-summary">' +
        '<div class="summary-cell"><span>' + esc(t('clockIn')) + '</span><strong>' + inHtml + '</strong></div>' +
        '<div class="summary-cell"><span>' + esc(t('clockOut')) + '</span><strong>' + outHtml + '</strong></div>' +
        '<div class="summary-cell"><span>' + esc(t('worked')) + '</span>' + workedHtml + '</div>' +
      '</div>' +
    '</section>' +

    '<section class="section">' +
      '<div class="section-head"><h2 class="section-title">' + esc(t('recentAttendance')) + '</h2></div>' +
      recentHtml +
    '</section>' +

    '<section class="section" id="ot-section">' +
      '<div class="section-head"><h2 class="section-title">' + esc(t('overtimeTitle')) + '</h2></div>' +
      '<div class="month-row">' + monthNavHtml('attendance', otMonth) + '</div>' +
      '<p class="section-caption">' + esc(t('otSubShort')) + '</p>' +
      targetBanner +
      '<div class="card ot-claim-card">' +
        '<div class="ot-claim-head">' +
          '<div class="ot-claim-heading">' +
            '<h3 class="ot-claim-title">' + esc(t('otClaimHeading')) + '</h3>' +
            '<p class="ot-claim-for">' + esc(viewingOther ? t('otClaimOf', { name: targetName, staffId: ot.staffId }) : t('otSub', { month: fmtMonth(otMonth) })) + '</p>' +
          '</div>' +
          (claim ? statusBadgeHtml(claim.status) : '') +
        '</div>' +
        '<div class="notice notice-info ot-note">' + icon('info') + '<span>' + esc(t('otRecordOnlyNote')) + '</span></div>' +
        '<div class="ot-area-row"><span class="ot-area-label">' + esc(t('otArea')) + '</span>' +
          '<strong class="ot-area-value' + (area ? '' : ' is-empty') + '">' + esc(area || '—') + '</strong></div>' +
        '<div class="stat-grid four">' +
          statTileHtml(t('otTotalsNormal'), fmtHours(totals.normal)) +
          statTileHtml(t('otTotalsRest'), fmtHours(totals.rest)) +
          statTileHtml(t('otTotalsPublic'), fmtHours(totals.public)) +
          statTileHtml(t('otTotalsTotal'), fmtHours(totals.total), 'is-accent') +
        '</div>' +
        statusNoteHtml +
        entriesHtml +
        (otActions ? '<div class="card-actions">' + otActions + '</div>' : '') +
      '</div>' +
      teamHtml +
    '</section>' +
    '</div>';

  if (state.scrollToOt) {
    state.scrollToOt = false;
    const otSection = $('#ot-section');
    if (otSection && typeof otSection.scrollIntoView === 'function') {
      try { otSection.scrollIntoView({ block: 'start' }); } catch (e) { /* older browsers */ }
    }
  }
}

/* --------------------------------------------------------------------------
   8b. OT ENTRY SHEET + CONFIRM ACTIONS
   -------------------------------------------------------------------------- */
function openOtEntrySheet(entry) {
  const ot = state.overtime;
  if (!ot) return;
  const myId = state.user ? normalizeId(state.user.staffId) : '';
  if (ot.staffId && normalizeId(ot.staffId) !== myId) return;
  const claim = ot.claim || null;
  if (claim && claim.status !== 'Draft') {
    toast(t('errLocked'), 'error');
    refreshOvertime(state.attendanceMonth, '');
    return;
  }
  const month = resolveMonth(ot.month || state.attendanceMonth);
  const today = todayKeyKL(serverNow());
  const editing = !!entry;
  let defaultDate = today.slice(0, 7) === month ? today : month + '-01';
  if (editing) defaultDate = entry.date;
  let dayType = editing ? (entry.dayType || 'Normal') : defaultDayTypeFor(defaultDate);
  const areaValue = claim && claim.area ? claim.area : '';
  const startValue = editing ? entry.start : '';
  const endValue = editing ? entry.end : '';
  const remarksValue = editing ? (entry.remarks || '') : '';

  function dayTypeButton(value, labelKey, hintKey) {
    return '<button type="button" class="type-btn day-type-btn" data-day-type="' + value + '" aria-pressed="' + (dayType === value ? 'true' : 'false') + '">' +
      '<strong>' + esc(t(labelKey)) + '</strong><small>' + esc(t(hintKey)) + '</small></button>';
  }

  const body = '<form id="ot-entry-form" novalidate>' +
    '<div class="form-grid-2">' +
      '<label class="field" for="ote-date"><span class="field-label">' + esc(t('otDate')) + '</span>' +
        '<input id="ote-date" class="input" type="date" value="' + esc(defaultDate) + '" min="' + esc(monthFirstDay(month)) + '" max="' + esc(monthLastDay(month)) + '"></label>' +
      '<div class="field"><span class="field-label">' + esc(t('otHoursAuto')) + '</span>' +
        '<div class="hours-readout" id="ote-hours-readout" aria-live="polite">' + esc(t('otHoursEmpty')) + '</div></div>' +
    '</div>' +
    '<div class="field"><span class="field-label">' + esc(t('otDayType')) + '</span>' +
      '<div class="type-toggle day-type-toggle" id="ote-daytype">' +
        dayTypeButton('Normal', 'otDayNormal', 'otDayNormalHint') +
        dayTypeButton('Rest', 'otDayRest', 'otDayRestHint') +
        dayTypeButton('Public', 'otDayPublic', 'otDayPublicHint') +
      '</div>' +
      '<p class="field-hint">' + esc(t('otDayHint')) + '</p></div>' +
    '<div class="form-grid-2">' +
      '<label class="field" for="ote-start"><span class="field-label">' + esc(t('otStart')) + '</span>' +
        '<input id="ote-start" class="input" type="time" value="' + esc(startValue) + '"></label>' +
      '<label class="field" for="ote-end"><span class="field-label">' + esc(t('otEnd')) + '</span>' +
        '<input id="ote-end" class="input" type="time" value="' + esc(endValue) + '"></label>' +
    '</div>' +
    '<label class="field" for="ote-area"><span class="field-label">' + esc(t('otArea')) + '</span>' +
      '<input id="ote-area" class="input" type="text" maxlength="80" autocomplete="off" placeholder="' + esc(t('otAreaPlaceholder')) + '" value="' + esc(areaValue) + '"></label>' +
    '<label class="field" for="ote-remarks"><span class="field-label">' + esc(t('otRemarks')) + '</span>' +
      '<textarea id="ote-remarks" class="textarea" maxlength="300" placeholder="' + esc(t('otRemarksPlaceholder')) + '">' + esc(remarksValue) + '</textarea></label>' +
    '<div class="form-error" id="ote-error" role="alert" hidden></div>' +
    '</form>';

  const footer = '<button type="button" class="btn btn-secondary" data-action="sheet-close">' + esc(t('cancel')) + '</button>' +
    '<button type="submit" form="ot-entry-form" id="ote-submit" class="btn btn-primary">' +
    icon('check') + '<span>' + esc(t('otSaveEntry')) + '</span></button>';

  const sheet = openSheet({
    title: editing ? t('otEditEntry') : t('otAddEntry'),
    subtitle: t('otSheetSub'),
    body: body,
    footer: footer
  });

  const form = $('#ot-entry-form', sheet.root);
  const dateInput = $('#ote-date', sheet.root);
  const startInput = $('#ote-start', sheet.root);
  const endInput = $('#ote-end', sheet.root);
  const areaInput = $('#ote-area', sheet.root);
  const remarksInput = $('#ote-remarks', sheet.root);
  const readout = $('#ote-hours-readout', sheet.root);
  const dayTypeWrap = $('#ote-daytype', sheet.root);
  const errorBox = $('#ote-error', sheet.root);
  const submitBtn = $('#ote-submit', sheet.root);
  let saving = false;

  function syncHoursReadout() {
    const hours = computeHoursClient(startInput.value, endInput.value);
    if (hours > 0) {
      readout.textContent = fmtHours(hours);
      readout.classList.remove('is-empty');
      readout.classList.toggle('is-warn', hours > 24);
    } else {
      readout.textContent = t('otHoursEmpty');
      readout.classList.add('is-empty');
      readout.classList.remove('is-warn');
    }
  }

  function syncDayButtons() {
    $$('[data-day-type]', dayTypeWrap).forEach(function (btn) {
      const active = btn.getAttribute('data-day-type') === dayType;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  dateInput.addEventListener('change', function () {
    if (isValidDateInput(dateInput.value)) {
      // Fri/Sat default to Rest Day; any day can still be changed to Public.
      dayType = defaultDayTypeFor(dateInput.value);
      syncDayButtons();
    }
    setFormError(errorBox, '');
  });
  dayTypeWrap.addEventListener('click', function (event) {
    const btn = event.target.closest ? event.target.closest('[data-day-type]') : null;
    if (!btn) return;
    dayType = btn.getAttribute('data-day-type');
    syncDayButtons();
    setFormError(errorBox, '');
  });
  [startInput, endInput].forEach(function (input) {
    input.addEventListener('input', function () { syncHoursReadout(); setFormError(errorBox, ''); });
    input.addEventListener('change', function () { syncHoursReadout(); setFormError(errorBox, ''); });
  });
  [areaInput, remarksInput].forEach(function (input) {
    input.addEventListener('input', function () { setFormError(errorBox, ''); });
  });

  syncDayButtons();
  syncHoursReadout();

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (saving) return;
    const date = dateInput.value;
    const start = startInput.value;
    const end = endInput.value;
    const hours = computeHoursClient(start, end);
    const area = areaInput.value.trim();
    const remarks = remarksInput.value.trim();

    if (!isValidDateInput(date)) { setFormError(errorBox, t('errDate')); dateInput.focus(); return; }
    if (date.slice(0, 7) !== month) { setFormError(errorBox, t('errDateInMonth', { month: fmtMonth(month) })); dateInput.focus(); return; }
    if (!DAY_TYPE_RE.test(start) || !DAY_TYPE_RE.test(end) || start === end) { setFormError(errorBox, t('errTime')); return; }
    if (!(hours > 0) || hours > 24) { setFormError(errorBox, t('errOtHours')); return; }
    if (area.length > 80) { setFormError(errorBox, t('errOtArea')); areaInput.focus(); return; }
    if (remarks.length > 300) { setFormError(errorBox, t('errRemarks')); remarksInput.focus(); return; }

    const payload = {
      month: month, date: date, dayType: dayType, start: start, end: end,
      area: area, remarks: remarks
    };
    if (editing) payload.entryId = entry.id;

    setFormError(errorBox, '');
    saving = true;
    setSheetLocked(true);
    setButtonBusy(submitBtn, true, t('saving'));
    try {
      const result = await api('saveOTEntry', payload);
      if (!state.token) return;
      saving = false;
      setSheetLocked(false);
      state.overtime = result;
      state.attendanceMonth = resolveMonth(result.month || month);
      closeSheet(true);
      toast(t('toastOtEntrySaved'), 'success');
      renderAttendance();
    } catch (err) {
      if (!state.token) return;
      saving = false;
      setSheetLocked(false);
      setButtonBusy(submitBtn, false);
      setFormError(errorBox, errorText(err));
      if (err.code === 'LOCKED' || err.code === 'NOT_FOUND' || err.code === 'FORBIDDEN') {
        closeSheet(true);
        toast(errorText(err), 'error');
        refreshOvertime(month, '');
      }
    }
  });
}

function confirmOtSubmit() {
  const ot = state.overtime;
  const claim = ot && ot.claim;
  if (!claim) return;
  const month = resolveMonth(ot.month || state.attendanceMonth);
  openConfirmDialog({
    icon: 'check-circle',
    title: t('otSubmitTitle'),
    text: t('otSubmitText', { month: fmtMonth(month), hours: fmtHours(ot.totals ? ot.totals.total : 0) }),
    confirmText: t('otSubmit'),
    confirmIcon: 'check',
    onConfirm: async function () {
      const result = await api('submitOTClaim', { claimId: claim.id, area: claim.area || '' });
      if (!state.token) return false;
      state.overtime = result;
      state.attendanceMonth = resolveMonth(result.month || month);
      closeSheet(true);
      toast(t('toastOtSubmitted'), 'success');
      renderAttendance();
      return true;
    }
  });
}

function confirmOtReopen() {
  const ot = state.overtime;
  const claim = ot && ot.claim;
  if (!claim) return;
  const month = resolveMonth(ot.month || state.attendanceMonth);
  openConfirmDialog({
    icon: 'refresh',
    title: t('otReopenTitle'),
    text: t('otReopenText'),
    confirmText: t('otReopen'),
    confirmIcon: 'refresh',
    onConfirm: async function () {
      const result = await api('reopenOTClaim', { claimId: claim.id });
      if (!state.token) return false;
      state.overtime = result;
      state.attendanceMonth = resolveMonth(result.month || month);
      closeSheet(true);
      toast(t('toastOtReopened'), 'success');
      renderAttendance();
      return true;
    }
  });
}

function confirmOtDelete(entryId) {
  const ot = state.overtime;
  const entry = ot && (ot.entries || []).filter(function (e) { return e.id === entryId; })[0];
  if (!entry) {
    toast(t('errNotFound'), 'error');
    refreshOvertime(state.attendanceMonth, '');
    return;
  }
  const month = resolveMonth(ot.month || state.attendanceMonth);
  openConfirmDialog({
    icon: 'trash',
    danger: true,
    title: t('otDeleteEntryTitle'),
    text: t('otDeleteEntryText', { date: fmtDate(entry.date), hours: fmtHours(entry.hours) }),
    confirmText: t('delete'),
    onConfirm: async function () {
      const result = await api('deleteOTEntry', { entryId: entryId });
      if (!state.token) return false;
      state.overtime = result;
      state.attendanceMonth = resolveMonth(result.month || month);
      closeSheet(true);
      toast(t('toastOtEntryDeleted'), 'success');
      renderAttendance();
      return true;
    }
  });
}

function viewOtForStaff(staffId) {
  const target = normalizeId(staffId);
  if (!target) return;
  state.otTarget = target;
  state.scrollToOt = true;
  refreshOvertime(resolveMonth(state.attendanceMonth), target);
}

function backToMyOvertime() {
  state.otTarget = '';
  state.scrollToOt = true;
  refreshOvertime(resolveMonth(state.attendanceMonth), '');
}

/* --------------------------------------------------------------------------
   9. CLAIMS VIEW — petty cash ledgers, personal expense claims, HR review,
      monthly receipt folder
   -------------------------------------------------------------------------- */
function selfStaffId() {
  return state.user ? normalizeId(state.user.staffId) : '';
}

function isOwnClaim(claim) {
  return !!claim && (claim.createdByMe || normalizeId(claim.staffId) === selfStaffId());
}

function findLedger(ledgerId) {
  const ledgers = (state.claims && state.claims.ledgers) || [];
  for (let i = 0; i < ledgers.length; i++) if (ledgers[i].id === ledgerId) return ledgers[i];
  return null;
}

function findLedgerEntry(entryId) {
  const ledgers = (state.claims && state.claims.ledgers) || [];
  for (let i = 0; i < ledgers.length; i++) {
    const entries = ledgers[i].entries || [];
    for (let j = 0; j < entries.length; j++) {
      if (entries[j].id === entryId) return { ledger: ledgers[i], entry: entries[j] };
    }
  }
  return null;
}

function findClaim(claimId) {
  const claims = (state.claims && state.claims.claims) || [];
  for (let i = 0; i < claims.length; i++) if (claims[i].id === claimId) return claims[i];
  return null;
}

function receiptChipHtml(receiptId, label) {
  if (!receiptId) return '';
  return '<button type="button" class="receipt-chip" data-action="view-receipt" data-receipt-id="' + esc(receiptId) + '">' +
    icon('receipt') + '<span>' + esc(label || t('receiptLabel')) + '</span></button>';
}

/* ------------------------------ Petty cash ------------------------------ */

function ledgerEntryHtml(ledger, entry) {
  const canEdit = ledger.status === 'Open' && (entry.createdByMe || isManager());
  const isIn = Number(entry.cashIn) > 0;
  const amountText = isIn ? '+ ' + fmtMoney(entry.cashIn) : '− ' + fmtMoney(entry.cashOut);
  const receiptLabel = entry.receiptName ? t('receiptLabel') + ' · ' + entry.receiptName : t('receiptLabel');
  return '<article class="ledger-entry">' +
    '<div class="ledger-entry-main">' +
      '<div class="ledger-entry-top">' +
        '<strong class="ledger-entry-amt ' + (isIn ? 'is-in' : 'is-out') + '">' + esc(amountText) + '</strong>' +
        '<span class="ledger-entry-bal">' + esc(t('pettyBalanceShort')) + ' ' + esc(fmtMoney(entry.balance)) + '</span>' +
      '</div>' +
      '<p class="ledger-entry-desc">' + esc(entry.description) + '</p>' +
      '<p class="ledger-entry-meta">' + esc(fmtDate(entry.date, { weekday: 'short', day: 'numeric', month: 'short' })) + ' · ' + esc(entry.staffName || entry.staffId) + '</p>' +
      (entry.receiptId ? '<div class="ledger-entry-receipt">' + receiptChipHtml(entry.receiptId, receiptLabel) + '</div>' : '') +
    '</div>' +
    (canEdit
      ? '<div class="row-actions">' +
          '<button type="button" class="icon-btn icon-btn-sm" data-action="petty-edit-entry" data-entry-id="' + esc(entry.id) + '" aria-label="' + esc(t('edit')) + '">' + icon('edit') + '</button>' +
          '<button type="button" class="icon-btn icon-btn-sm danger" data-action="petty-delete-entry" data-entry-id="' + esc(entry.id) + '" aria-label="' + esc(t('delete')) + '">' + icon('trash') + '</button>' +
        '</div>'
      : '') +
  '</article>';
}

function ledgerCardHtml(ledger) {
  const isHr = isManager();
  const entries = ledger.entries || [];
  const open = ledger.status === 'Open';
  let note = '';
  if (ledger.status === 'Submitted') {
    note = '<p class="record-note warn">' + icon('clock') + '<span>' +
      esc(t('pettySubmittedNote', { date: fmtDateTime(ledger.submittedAt) })) +
      (ledger.submittedByName ? ' · ' + esc(ledger.submittedByName) : '') + '</span></p>';
  } else if (ledger.status === 'Closed') {
    note = '<p class="record-note ok">' + icon('check-circle') + '<span>' +
      esc(t('pettyClosedNote', { date: fmtDateTime(ledger.receivedAt) })) +
      (ledger.receivedByName ? ' · ' + esc(ledger.receivedByName) : '') + '</span></p>';
  } else {
    note = '<p class="record-note">' + icon('info') + '<span>' + esc(t('pettyOpenNote')) + '</span></p>';
  }
  if (!open) {
    note += '<p class="record-note subtle">' + icon('lock') + '<span>' + esc(t('pettyLockNote')) + '</span></p>';
  }

  let actions = '';
  if (open) {
    actions += '<button type="button" class="btn btn-primary btn-sm" data-action="petty-add-entry" data-ledger-id="' + esc(ledger.id) + '">' +
      icon('plus') + '<span>' + esc(t('pettyAddEntry')) + '</span></button>';
    if (entries.length) {
      actions += '<button type="button" class="btn btn-soft btn-sm" data-action="petty-submit" data-ledger-id="' + esc(ledger.id) + '">' +
        icon('check-circle') + '<span>' + esc(t('pettySubmit')) + '</span></button>';
    }
  } else if (isHr) {
    actions += '<button type="button" class="btn btn-soft btn-sm" data-action="petty-reopen" data-ledger-id="' + esc(ledger.id) + '">' +
      icon('refresh') + '<span>' + esc(t('pettyReopen')) + '</span></button>';
    if (ledger.status === 'Submitted') {
      actions += '<button type="button" class="btn btn-primary btn-sm" data-action="petty-receive" data-ledger-id="' + esc(ledger.id) + '">' +
        icon('check') + '<span>' + esc(t('pettyReceive')) + '</span></button>';
    }
  }

  return '<article class="card ledger-card" data-ledger-card="' + esc(ledger.id) + '">' +
    '<div class="ledger-head">' +
      '<div class="ledger-head-main">' +
        '<h3 class="ledger-name">' + esc(ledger.area) + '</h3>' +
        '<p class="ledger-meta">' + esc(t('pettyBy', { name: ledger.createdByName || ledger.createdBy })) + ' · ' +
          esc(t('pettyEntryCount', { count: entries.length })) + '</p>' +
      '</div>' +
      statusBadgeHtml(ledger.status) +
    '</div>' +
    '<div class="stat-grid three">' +
      statTileHtml(t('pettyTotalIn'), fmtMoney(ledger.totalIn)) +
      statTileHtml(t('pettyTotalOut'), fmtMoney(ledger.totalOut)) +
      statTileHtml(t('pettyBalance'), fmtMoney(ledger.balance), 'is-accent') +
    '</div>' +
    note +
    (entries.length
      ? '<div class="ledger-entries">' + entries.map(function (e) { return ledgerEntryHtml(ledger, e); }).join('') + '</div>'
      : '<p class="ledger-empty">' + esc(t('pettyNoEntries')) + '</p>') +
    (actions ? '<div class="card-actions">' + actions + '</div>' : '') +
  '</article>';
}

function isFolderOpen(kind, key, defaultOpen) {
  const map = state.claimsOpenFolders && state.claimsOpenFolders[kind];
  if (map && Object.prototype.hasOwnProperty.call(map, key)) return !!map[key];
  return !!defaultOpen;
}

function pettyTabHtml(month) {
  const data = state.claims;
  const ledgers = data.ledgers || [];
  let actions = '';
  if (data.isHr) {
    actions += '<button type="button" class="btn btn-secondary btn-sm" data-action="claims-print-handout">' +
      icon('printer') + '<span>' + esc(t('pettyPrintHandout')) + '</span></button>';
  }
  actions += '<button type="button" class="btn btn-primary btn-sm" data-action="petty-new-ledger">' +
    icon('plus') + '<span>' + esc(t('pettyNewLedger')) + '</span></button>';
  if (!ledgers.length) {
    return '<div class="action-bar">' + actions + '</div>' +
      emptyCard('wallet', t('pettyNoLedgersTitle', { month: fmtMonth(month) }), t('pettyNoLedgersText'));
  }

  // Group all petty cash ledgers from the same staff into one folder.
  const groups = [];
  const index = {};
  ledgers.forEach(function (l) {
    const staffId = normalizeId(l.createdBy || l.createdByName || 'STAFF');
    const name = l.createdByName || l.createdBy || staffId;
    if (!(staffId in index)) {
      index[staffId] = groups.length;
      groups.push({ key: staffId, name: name, staffId: normalizeId(l.createdBy || ''), items: [], entryCount: 0, balance: 0, hasWaiting: false });
    }
    const g = groups[index[staffId]];
    g.items.push(l);
    g.entryCount += (l.entries || []).length;
    g.balance += Number(l.balance) || 0;
    if (l.status === 'Submitted') g.hasWaiting = true;
  });
  groups.sort(function (a, b) { return a.name.localeCompare(b.name); });

  const single = groups.length === 1;
  const foldersHtml = groups.map(function (g) {
    const hasHighlight = !!state.highlightLedger && g.items.some(function (l) { return l.id === state.highlightLedger; });
    const open = hasHighlight || isFolderOpen('petty', g.key, single);
    const meta = (g.staffId ? g.staffId + ' · ' : '') +
      t('pettyFolderSummary', { ledgers: g.items.length, entries: g.entryCount, balance: fmtMoney(g.balance) });
    return '<section class="staff-folder receipt-group' + (open ? ' is-open' : '') + '">' +
      '<button type="button" class="staff-folder-head" data-action="toggle-petty-folder" data-staff-key="' + esc(g.key) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
        '<div class="avatar">' + esc(initials(g.name)) + '</div>' +
        '<div class="staff-folder-main">' +
          '<div class="staff-folder-top">' +
            '<h3 class="staff-folder-name">' + esc(g.name) + '</h3>' +
            (g.hasWaiting ? statusBadgeHtml('Submitted') : '') +
          '</div>' +
          '<p class="staff-folder-meta">' + esc(meta) + '</p>' +
        '</div>' +
        '<span class="count-pill">' + esc(String(g.items.length)) + '</span>' +
        icon('chevron-down', 'staff-folder-chev') +
      '</button>' +
      (open
        ? '<div class="staff-folder-body"><div class="list-stack">' + g.items.map(ledgerCardHtml).join('') + '</div></div>'
        : '') +
    '</section>';
  }).join('');

  return '<div class="action-bar">' + actions + '</div>' +
    '<div class="list-stack">' + foldersHtml + '</div>';
}

/* --------------------------- Personal claims --------------------------- */

function claimNoteHtml(claim) {
  if (claim.status === 'Draft') {
    return '<p class="record-note">' + icon('edit') + '<span>' + esc(t('claimDraftNote')) + '</span></p>';
  }
  if (claim.status === 'Submitted') {
    return '<p class="record-note warn">' + icon('clock') + '<span>' + esc(t('claimSubmittedNote')) + '</span></p>';
  }
  if (claim.status !== 'Approved' && claim.status !== 'Rejected') return '';
  const good = claim.status === 'Approved';
  let html = '<p class="record-note ' + (good ? 'ok' : 'bad') + '">' + icon(good ? 'check-circle' : 'x') + '<span>' +
    esc(t('claimReviewedNote', { name: claim.reviewedByName || claim.reviewedBy || '', date: fmtDateTime(claim.reviewedAt) })) +
    '</span></p>';
  if (claim.reviewComment) {
    html += '<p class="review-comment"><strong>' + esc(t('claimReviewComment')) + '</strong><span>' + esc(claim.reviewComment) + '</span></p>';
  }
  return html;
}

function claimCardHtml(claim, opts) {
  const o = opts || {};
  return '<article class="card claim-card" data-claim-id="' + esc(claim.id) + '">' +
    '<div class="claim-head">' +
      '<div class="claim-head-main">' +
        '<span class="cat-chip">' + esc(claimCategoryLabel(claim.category)) + '</span>' +
        (o.showStaff ? '<p class="claim-staff">' + icon('user') + '<span>' + esc(claim.staffName || claim.staffId) + ' · ' + esc(claim.staffId) + '</span></p>' : '') +
      '</div>' +
      '<strong class="claim-amount">' + esc(fmtMoney(claim.amount)) + '</strong>' +
    '</div>' +
    '<div class="claim-sub">' +
      '<span class="claim-date">' + icon('calendar') + esc(fmtDate(claim.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })) + '</span>' +
      statusBadgeHtml(claim.status) +
    '</div>' +
    '<p class="claim-desc">' + esc(claim.description) + '</p>' +
    '<div class="claim-receipt-row">' +
      (claim.receiptId
        ? receiptChipHtml(claim.receiptId, t('receiptLabel'))
        : '<span class="receipt-none">' + icon('receipt') + esc(t('claimNoReceipt')) + '</span>') +
    '</div>' +
    claimNoteHtml(claim) +
    (o.extraHtml || '') +
    (o.actions ? '<div class="card-actions">' + o.actions + '</div>' : '') +
  '</article>';
}

function ownClaimActionsHtml(claim) {
  if (claim.status !== 'Draft') return '';
  return '<button type="button" class="btn btn-soft btn-sm" data-action="claim-edit" data-claim-id="' + esc(claim.id) + '">' +
      icon('edit') + '<span>' + esc(t('claimEditBtn')) + '</span></button>' +
    '<button type="button" class="btn btn-danger-soft btn-sm" data-action="claim-delete" data-claim-id="' + esc(claim.id) + '">' +
      icon('trash') + '<span>' + esc(t('delete')) + '</span></button>';
}

function mineTabHtml(month) {
  const data = state.claims;
  const own = (data.claims || []).filter(isOwnClaim);
  const count = function (status) {
    return own.filter(function (c) { return c.status === status; }).length;
  };
  const draftCount = count('Draft');
  const actions = '<button type="button" class="btn btn-primary btn-sm" data-action="claim-new">' +
      icon('plus') + '<span>' + esc(t('claimNew')) + '</span></button>' +
    '<button type="button" class="btn btn-soft btn-sm" data-action="claims-submit-month"' + (draftCount ? '' : ' disabled') + '>' +
      icon('check-circle') + '<span>' + esc(t('claimSubmit')) + '</span></button>' +
    '<button type="button" class="btn btn-secondary btn-sm" data-action="claims-print-mine">' +
      icon('printer') + '<span>' + esc(t('claimPrintMine')) + '</span></button>';

  return '<div class="action-bar">' + actions + '</div>' +
    '<div class="stat-grid four claim-stats">' +
      statTileHtml(t('claimDraftsTile'), String(draftCount)) +
      statTileHtml(t('claimWithHrTile'), String(count('Submitted'))) +
      statTileHtml(t('claimApprovedTile'), String(count('Approved'))) +
      statTileHtml(t('claimRejectedTile'), String(count('Rejected'))) +
    '</div>' +
    (own.length
      ? '<div class="list-stack">' + own.map(function (c) {
          return claimCardHtml(c, { showStaff: false, actions: ownClaimActionsHtml(c) });
        }).join('') + '</div>'
      : emptyCard('receipt', t('claimNoClaimsTitle', { month: fmtMonth(month) }), t('claimNoClaimsText')));
}

function reviewTabHtml(month) {
  const claims = state.claims.claims || [];
  const pending = claims.filter(function (c) { return c.status === 'Submitted'; });
  const pendingTotal = pending.reduce(function (sum, c) { return sum + (Number(c.amount) || 0); }, 0);

  const pendingHtml = pending.map(function (c) {
    if (c.createdByMe) {
      return claimCardHtml(c, {
        showStaff: true,
        extraHtml: '<p class="record-note">' + icon('info') + '<span>' + esc(t('claimOwnNote')) + '</span></p>'
      });
    }
    const actions =
      '<button type="button" class="btn btn-danger-soft btn-sm" data-action="claim-review" data-claim-id="' + esc(c.id) + '" data-decision="Rejected">' +
        icon('x') + '<span>' + esc(t('claimReject')) + '</span></button>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="claim-review" data-claim-id="' + esc(c.id) + '" data-decision="Approved">' +
        icon('check') + '<span>' + esc(t('claimApprove')) + '</span></button>';
    return claimCardHtml(c, { showStaff: true, actions: actions });
  }).join('');

  const queueHtml = pending.length
    ? (pendingTotal > 0 ? '<p class="section-caption">' + esc(t('claimTotalLabel')) + ' ' + esc(fmtMoney(pendingTotal)) + '</p>' : '') +
      '<div class="list-stack">' + pendingHtml + '</div>'
    : emptyCard('check-circle', t('claimQueueEmptyTitle'), t('claimQueueEmptyText', { month: fmtMonth(month) }));

  let allSection = '';
  if (claims.length) {
    allSection = '<section class="section">' +
      '<div class="section-head"><h2 class="section-title">' + esc(t('claimAllHead')) + '</h2>' +
      '<span class="count-pill">' + esc(String(claims.length)) + '</span></div>' +
      '<div class="card claim-rows">' + claims.map(function (c) {
        return '<div class="claim-row">' +
          '<div class="claim-row-main"><strong>' + esc(c.staffName || c.staffId) + '</strong>' +
            '<span>' + esc(claimCategoryLabel(c.category)) + ' · ' + esc(fmtDate(c.date)) + '</span></div>' +
          '<div class="claim-row-side"><strong>' + esc(fmtMoney(c.amount)) + '</strong>' + statusBadgeHtml(c.status) + '</div>' +
        '</div>';
      }).join('') + '</div>' +
    '</section>';
  }

  return '<div class="section-head"><h2 class="section-title">' + esc(t('claimPendingHead')) + '</h2>' +
      '<span class="count-pill">' + esc(String(pending.length)) + '</span></div>' +
    queueHtml + allSection;
}

function receiptsTabHtml(month) {
  const receipts = state.claims.monthReceipts || [];
  let html = '<div class="section-head"><h2 class="section-title">' + esc(t('receiptsTitle', { month: fmtMonth(month) })) + '</h2>' +
    '<span class="count-pill">' + esc(String(receipts.length)) + '</span></div>' +
    '<p class="section-caption">' + esc(t('receiptsTotalCount', { count: receipts.length })) + '</p>';
  if (!receipts.length) {
    return html + emptyCard('receipt', t('receiptsEmptyTitle'), t('receiptsEmptyText'));
  }
  // Group all receipts (both petty cash and personal claims) into one folder per staff member.
  const groups = [];
  const index = {};
  receipts.forEach(function (r) {
    const staffId = normalizeId(r.ownerStaffId || r.staffName || 'STAFF');
    const name = r.staffName || r.ownerStaffId || staffId;
    if (!(staffId in index)) {
      index[staffId] = groups.length;
      groups.push({ key: staffId, name: name, staffId: normalizeId(r.ownerStaffId || ''), pettyCount: 0, claimCount: 0, items: [] });
    }
    const g = groups[index[staffId]];
    if (r.module === 'pettycash') g.pettyCount++;
    else g.claimCount++;
    g.items.push(r);
  });
  groups.sort(function (a, b) { return a.name.localeCompare(b.name); });

  const single = groups.length === 1;
  html += '<div class="list-stack">' + groups.map(function (g) {
    const open = isFolderOpen('receipts', g.key, single);
    const parts = [];
    if (g.staffId) parts.push(g.staffId);
    if (g.pettyCount) parts.push(t('receiptsBreakPetty', { count: g.pettyCount }));
    if (g.claimCount) parts.push(t('receiptsBreakClaim', { count: g.claimCount }));
    return '<section class="staff-folder receipt-group' + (open ? ' is-open' : '') + '">' +
      '<button type="button" class="staff-folder-head" data-action="toggle-receipt-folder" data-staff-key="' + esc(g.key) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
        '<div class="avatar">' + esc(initials(g.name)) + '</div>' +
        '<div class="staff-folder-main">' +
          '<div class="staff-folder-top"><h3 class="staff-folder-name">' + esc(g.name) + '</h3></div>' +
          '<p class="staff-folder-meta">' + esc(parts.join(' · ')) + '</p>' +
        '</div>' +
        '<span class="count-pill">' + esc(String(g.items.length)) + '</span>' +
        icon('chevron-down', 'staff-folder-chev') +
      '</button>' +
      (open
        ? '<div class="staff-folder-body">' + g.items.map(function (r) {
            const tag = r.module === 'pettycash'
              ? t('receiptsTagPetty', { area: r.area || '—' })
              : t('receiptsTagClaim');
            return '<article class="receipt-row">' +
              '<span class="receipt-row-icon">' + icon('receipt') + '</span>' +
              '<div class="receipt-row-main">' +
                '<span class="receipt-tag ' + (r.module === 'pettycash' ? 'is-petty' : 'is-claim') + '">' + esc(tag) + '</span>' +
                '<strong>' + esc(r.fileName) + '</strong>' +
                '<span>' + esc(fmtBytes(r.size)) + ' · ' + esc(fmtDate(r.createdAt)) + '</span></div>' +
              '<div class="receipt-row-actions">' +
                '<button type="button" class="btn btn-soft btn-sm" data-action="view-receipt" data-receipt-id="' + esc(r.id) + '">' +
                  icon('eye') + '<span>' + esc(t('receiptView')) + '</span></button>' +
                '<button type="button" class="btn btn-secondary btn-sm" data-action="receipt-download" data-receipt-id="' + esc(r.id) + '">' +
                  icon('download') + '<span>' + esc(t('receiptDownload')) + '</span></button>' +
              '</div>' +
            '</article>';
          }).join('') + '</div>'
        : '') +
    '</section>';
  }).join('') + '</div>';
  return html;
}

function renderClaims() {
  const main = $('#main-content');
  const data = state.claims;
  if (!main || !data) return;
  renderUserChrome();
  const month = resolveMonth(data.month || state.claimsMonth);
  state.claimsMonth = month;
  data.month = month;
  const isHr = !!data.isHr;
  const ledgers = data.ledgers || [];
  const claims = data.claims || [];
  const ownClaims = claims.filter(isOwnClaim);
  const reviewQueue = claims.filter(function (c) { return c.status === 'Submitted'; });
  const receipts = isHr ? (data.monthReceipts || []) : [];

  const tabs = [
    { id: 'petty', label: t('claimsTabPetty'), count: ledgers.length },
    { id: 'mine', label: t('claimsTabMine'), count: ownClaims.length }
  ];
  if (isHr) {
    tabs.push({ id: 'review', label: t('claimsTabReview'), count: reviewQueue.length });
    tabs.push({ id: 'receipts', label: t('claimsTabReceipts'), count: receipts.length });
  }
  let sub = state.claimsSubTab;
  if (!tabs.some(function (x) { return x.id === sub; })) sub = 'petty';
  state.claimsSubTab = sub;

  const subtabsHtml = '<div class="subtabs' + (tabs.length > 3 ? ' is-wrap' : '') + '" role="tablist" aria-label="' + esc(t('claimsTitle')) + '">' +
    tabs.map(function (x) {
      const active = x.id === sub;
      return '<button type="button" role="tab" class="subtab' + (active ? ' is-active' : '') + '" aria-selected="' + (active ? 'true' : 'false') + '" data-action="claims-subtab" data-subtab="' + esc(x.id) + '">' +
        '<span class="subtab-label">' + esc(x.label) + '</span>' +
        (x.count ? '<span class="subtab-count">' + esc(String(x.count)) + '</span>' : '') +
      '</button>';
    }).join('') + '</div>';

  let bodyHtml = '';
  if (sub === 'petty') bodyHtml = pettyTabHtml(month);
  else if (sub === 'mine') bodyHtml = mineTabHtml(month);
  else if (sub === 'review') bodyHtml = isHr ? reviewTabHtml(month) : pettyTabHtml(month);
  else if (sub === 'receipts') bodyHtml = isHr ? receiptsTabHtml(month) : pettyTabHtml(month);

  main.innerHTML = '<div class="view">' +
    '<div class="page-intro">' +
      '<p class="eyebrow">' + esc(t('claimsSub', { month: fmtMonth(month) })) + '</p>' +
      '<h1>' + esc(t('claimsTitle')) + '</h1>' +
    '</div>' +
    '<div class="month-row">' + monthNavHtml('claims', month) + '</div>' +
    subtabsHtml +
    '<div class="subtab-body">' + bodyHtml + '</div>' +
  '</div>';

  if (state.highlightLedger) {
    const wanted = state.highlightLedger;
    state.highlightLedger = '';
    const safe = (window.CSS && typeof window.CSS.escape === 'function')
      ? window.CSS.escape(wanted)
      : String(wanted).replace(/[^A-Za-z0-9_-]/g, '');
    const card = main.querySelector('[data-ledger-card="' + safe + '"]');
    if (card) {
      card.classList.add('is-highlight');
      window.setTimeout(function () { card.classList.remove('is-highlight'); }, 2800);
      if (typeof card.scrollIntoView === 'function') {
        try { card.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* older browsers */ }
      }
    }
  }
}

async function switchClaimsSubTab(sub) {
  if (!state.claims) return;
  if (sub !== 'petty' && sub !== 'mine' && sub !== 'review' && sub !== 'receipts') return;
  const isHr = !!state.claims.isHr;
  if ((sub === 'review' || sub === 'receipts') && !isHr) return;
  state.claimsSubTab = sub;
  renderClaims();
}

/* --------------- Receipt picker: choose, resize and compress --------------- */

function receiptPickerHtml(prefix, labelText, hintText) {
  return '<div class="receipt-field" id="' + prefix + '-field">' +
    '<span class="field-label">' + esc(labelText) + '</span>' +
    (hintText ? '<p class="field-hint">' + esc(hintText) + '</p>' : '') +
    '<input type="file" id="' + prefix + '-file" class="receipt-file" accept="image/jpeg,image/png,image/webp" tabindex="-1" aria-hidden="true">' +
    '<div class="receipt-picker">' +
      '<button type="button" class="receipt-drop" id="' + prefix + '-drop">' + icon('camera') + '<span>' + esc(t('receiptPick')) + '</span></button>' +
      '<div class="receipt-preview" id="' + prefix + '-preview" hidden>' +
        '<img id="' + prefix + '-img" alt="' + esc(t('receiptPhotoAlt')) + '" src="">' +
        '<div class="receipt-preview-main">' +
          '<strong class="receipt-preview-name" id="' + prefix + '-name"></strong>' +
          '<span class="receipt-preview-meta" id="' + prefix + '-meta"></span>' +
        '</div>' +
        '<div class="receipt-preview-actions">' +
          '<button type="button" class="btn btn-soft btn-sm" id="' + prefix + '-change">' + esc(t('receiptChange')) + '</button>' +
          '<button type="button" class="btn btn-danger-soft btn-sm" id="' + prefix + '-remove">' + esc(t('receiptRemove')) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="receipt-busy" id="' + prefix + '-busy" hidden><span class="spinner"></span><span>' + esc(t('receiptProcessing')) + '</span></div>' +
    '</div>' +
  '</div>';
}

function receiptFileError(key) {
  const err = new Error(key);
  err.receiptKey = key;
  return err;
}

function dataUrlByteLength(dataUrl) {
  const comma = String(dataUrl || '').indexOf('base64,');
  const b64 = comma === -1 ? '' : String(dataUrl).slice(comma + 7);
  if (!b64) return 0;
  return Math.floor(b64.length * 3 / 4) - (b64.slice(-2) === '==' ? 2 : b64.slice(-1) === '=' ? 1 : 0);
}

function readFileAsDataUrl(file) {
  return new Promise(function (resolve, reject) {
    let reader;
    try { reader = new FileReader(); } catch (e) { reject(receiptFileError('errReceiptRead')); return; }
    reader.onload = function () {
      if (typeof reader.result === 'string' && reader.result.indexOf('data:') === 0) resolve(reader.result);
      else reject(receiptFileError('errReceiptRead'));
    };
    reader.onerror = function () { reject(receiptFileError('errReceiptRead')); };
    reader.onabort = function () { reject(receiptFileError('errReceiptRead')); };
    try { reader.readAsDataURL(file); } catch (e) { reject(receiptFileError('errReceiptRead')); }
  });
}

function loadImageFromDataUrl(dataUrl) {
  return new Promise(function (resolve, reject) {
    const img = new Image();
    img.onload = function () { resolve(img); };
    img.onerror = function () { reject(receiptFileError('errReceiptRead')); };
    img.src = dataUrl;
  });
}

// Resize + re-encode to JPEG so uploads stay small (receipts only need to be readable).
async function compressReceiptFile(file) {
  const ALLOWED = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  let type = String(file.type || '').toLowerCase();
  const nameLooksOk = /\.(jpe?g|png|webp)$/i.test(file.name || '');
  if (ALLOWED.indexOf(type) === -1) {
    if (type || !nameLooksOk) throw receiptFileError('errFileType');
    type = /\.png$/i.test(file.name) ? 'image/png' : /\.webp$/i.test(file.name) ? 'image/webp' : 'image/jpeg';
  }
  if (file.size > 30 * 1024 * 1024) throw receiptFileError('errReceiptSize');

  const dataUrl = await readFileAsDataUrl(file);
  const img = await loadImageFromDataUrl(dataUrl);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) throw receiptFileError('errReceiptRead');

  const MAX_SIDE = 1600;
  const scale = Math.min(1, MAX_SIDE / Math.max(srcW, srcH));
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  let outUrl = '';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(img, 0, 0, outW, outH);
    const qualities = [0.82, 0.72, 0.6, 0.5];
    for (let i = 0; i < qualities.length; i++) {
      let url = '';
      try { url = canvas.toDataURL('image/jpeg', qualities[i]); } catch (e) { url = ''; }
      if (url && url.indexOf('data:image/jpeg;base64,') === 0 && dataUrlByteLength(url) > 0) {
        outUrl = url;
        if (dataUrlByteLength(url) <= MAX_RECEIPT_BYTES) break;
      }
    }
  } catch (e) {
    outUrl = '';
  }

  let mimeType = 'image/jpeg';
  let fileName = String(file.name || 'receipt').replace(/\.[^.]+$/, '') || 'receipt';
  if (outUrl) {
    fileName = fileName.slice(0, 60) + '.jpg';
  } else {
    // Canvas unavailable: fall back to the original when it is already small and allowed.
    if (ALLOWED.indexOf(type) === -1 || dataUrlByteLength(dataUrl) > MAX_RECEIPT_BYTES) {
      throw receiptFileError('errReceiptRead');
    }
    outUrl = dataUrl;
    mimeType = type === 'image/jpg' ? 'image/jpeg' : type;
  }
  const bytes = dataUrlByteLength(outUrl);
  if (!(bytes > 0)) throw receiptFileError('errReceiptRead');
  if (bytes > MAX_RECEIPT_BYTES) throw receiptFileError('errReceiptSize');
  const comma = outUrl.indexOf('base64,');
  return {
    fileName: fileName.slice(0, 80),
    mimeType: mimeType,
    dataBase64: outUrl.slice(comma + 7),
    sizeBytes: bytes
  };
}

function createReceiptPicker(root, prefix, opts) {
  const o = opts || {};
  const fileInput = $('#' + prefix + '-file', root);
  const dropBtn = $('#' + prefix + '-drop', root);
  const preview = $('#' + prefix + '-preview', root);
  const img = $('#' + prefix + '-img', root);
  const nameEl = $('#' + prefix + '-name', root);
  const metaEl = $('#' + prefix + '-meta', root);
  const changeBtn = $('#' + prefix + '-change', root);
  const removeBtn = $('#' + prefix + '-remove', root);
  const busyEl = $('#' + prefix + '-busy', root);
  let picked = null;
  let busy = false;
  let seq = 0;

  function onError(message) { if (typeof o.onError === 'function') o.onError(message || ''); }

  function paint() {
    if (picked) {
      img.src = 'data:' + picked.mimeType + ';base64,' + picked.dataBase64;
      nameEl.textContent = picked.fileName;
      metaEl.textContent = fmtBytes(picked.sizeBytes);
      preview.hidden = false;
      dropBtn.hidden = true;
      busyEl.hidden = true;
      changeBtn.disabled = false;
      removeBtn.disabled = false;
    } else {
      preview.hidden = true;
      dropBtn.hidden = false;
      busyEl.hidden = !busy;
      dropBtn.disabled = busy;
      img.removeAttribute('src');
    }
  }

  function openFile() {
    if (busy) return;
    try { fileInput.value = ''; } catch (e) { /* ignore */ }
    fileInput.click();
  }

  dropBtn.addEventListener('click', openFile);
  changeBtn.addEventListener('click', openFile);
  removeBtn.addEventListener('click', function () {
    if (busy) return;
    seq++;
    picked = null;
    onError('');
    paint();
  });

  fileInput.addEventListener('change', async function () {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    const mySeq = ++seq;
    busy = true;
    picked = null;
    onError('');
    paint();
    try {
      const result = await compressReceiptFile(file);
      if (mySeq !== seq) return;
      busy = false;
      picked = result;
      paint();
    } catch (err) {
      if (mySeq !== seq) return;
      busy = false;
      picked = null;
      paint();
      const msg = err && err.receiptKey ? t(err.receiptKey) : t('errReceiptRead');
      onError(msg);
    }
  });

  paint();
  return {
    get: function () { return picked; },
    isBusy: function () { return busy; },
    clear: function () { seq++; picked = null; busy = false; paint(); }
  };
}

/* --------------------------- Receipt viewing --------------------------- */

function safeReceiptMime(mime) {
  const m = String(mime || '').toLowerCase();
  return RECEIPT_MIME_TYPES.indexOf(m) !== -1 ? m : 'image/jpeg';
}

function receiptDataUrl(receipt) {
  return 'data:' + safeReceiptMime(receipt.mimeType) + ';base64,' + String(receipt.dataBase64 || '');
}

function openReceiptSheet(receiptId) {
  if (!receiptId) return;
  const body = '<div class="receipt-view" id="receipt-view-body">' +
      '<div class="receipt-loading"><span class="spinner spinner-lg"></span><span>' + esc(t('receiptLoading')) + '</span></div>' +
    '</div>';
  const footer = '<button type="button" class="btn btn-secondary btn-block" data-action="sheet-close">' + esc(t('close')) + '</button>';
  const sheet = openSheet({ title: t('receiptLabel'), subtitle: t('receiptSheetSub', { size: '…' }), body: body, footer: footer });
  const viewBody = $('#receipt-view-body', sheet.root);
  const titleEl = $('.sheet-title', sheet.root);
  const subEl = $('.sheet-subtitle', sheet.root);
  const footerEl = sheet.footer;

  function stillOpen() {
    return state.sheetOpen && document.body.contains(sheet.root);
  }

  async function load() {
    viewBody.innerHTML = '<div class="receipt-loading"><span class="spinner spinner-lg"></span><span>' + esc(t('receiptLoading')) + '</span></div>';
    try {
      const res = await api('getReceipt', { receiptId: receiptId });
      if (!stillOpen()) return;
      const receipt = res.receipt || {};
      const name = receipt.fileName || t('receiptLabel');
      if (titleEl) titleEl.textContent = name;
      if (subEl) subEl.textContent = t('receiptSheetSub', { size: Math.max(1, Math.round((Number(receipt.size) || 0) / 1024)) });
      viewBody.innerHTML = '<img class="receipt-full" src="' + receiptDataUrl(receipt) + '" alt="' + esc(t('receiptPhotoAlt')) + '">';
      if (footerEl) {
        footerEl.innerHTML =
          '<button type="button" class="btn btn-secondary" data-action="sheet-close">' + esc(t('close')) + '</button>' +
          '<a class="btn btn-primary" id="receipt-save-link" download="' + esc(receipt.fileName || 'receipt.jpg') + '" href="' + receiptDataUrl(receipt) + '">' +
            icon('download') + '<span>' + esc(t('receiptDownload')) + '</span></a>';
      }
    } catch (err) {
      if (!stillOpen()) return;
      if (!state.token) return;
      viewBody.innerHTML = '<div class="receipt-error">' + icon('alert') + '<p>' + esc(t('receiptFail') + ' ' + errorText(err)) + '</p>' +
        '<button type="button" class="btn btn-soft btn-sm" data-action="receipt-retry" data-receipt-id="' + esc(receiptId) + '">' +
        icon('refresh') + '<span>' + esc(t('retry')) + '</span></button></div>';
    }
  }

  // Retry button lives inside the sheet body; intercept clicks locally.
  viewBody.addEventListener('click', function (event) {
    const btn = event.target && event.target.closest ? event.target.closest('[data-action="receipt-retry"]') : null;
    if (!btn) return;
    event.stopPropagation();
    load();
  });
  load();
}

async function downloadReceipt(receiptId) {
  try {
    const res = await api('getReceipt', { receiptId: receiptId });
    if (!state.token) return;
    const receipt = res.receipt || {};
    const link = document.createElement('a');
    link.href = receiptDataUrl(receipt);
    link.download = receipt.fileName || 'receipt.jpg';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    window.setTimeout(function () { if (link.parentNode) link.parentNode.removeChild(link); }, 1500);
  } catch (err) {
    if (state.token) toast(errorText(err), 'error');
  }
}

/* --------------------- Confirm dialogs (shared helper) --------------------- */

function openConfirmDialog(opts) {
  const o = opts || {};
  const danger = !!o.danger;
  const html = '<div class="confirm-card" role="dialog" aria-modal="true" aria-labelledby="confirm-title" tabindex="-1">' +
    '<div class="confirm-icon' + (danger ? ' danger' : '') + '">' + icon(o.icon || 'info') + '</div>' +
    '<h2 class="confirm-title" id="confirm-title">' + esc(o.title || '') + '</h2>' +
    '<p class="confirm-text">' + esc(o.text || '') + '</p>' +
    '<div class="form-error" id="confirm-error" role="alert" hidden></div>' +
    '<div class="confirm-actions">' +
      '<button type="button" class="btn btn-secondary" data-action="sheet-close" data-autofocus>' + esc(t('cancel')) + '</button>' +
      '<button type="button" class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" id="confirm-ok">' +
        icon(o.confirmIcon || (danger ? 'trash' : 'check')) + '<span>' + esc(o.confirmText || t('confirm')) + '</span></button>' +
    '</div></div>';
  const sheet = openSheet({ dialog: true, html: html });
  const okBtn = $('#confirm-ok', sheet.root);
  const errorBox = $('#confirm-error', sheet.root);
  let busy = false;

  okBtn.addEventListener('click', async function () {
    if (busy) return;
    busy = true;
    setFormError(errorBox, '');
    setButtonBusy(okBtn, true, t('saving'));
    try {
      const done = await o.onConfirm();
      if (done === false) {
        busy = false;
        if (document.body.contains(okBtn)) setButtonBusy(okBtn, false);
      }
    } catch (err) {
      if (!state.token) return;
      busy = false;
      if (document.body.contains(okBtn)) setButtonBusy(okBtn, false);
      if (err && (err.code === 'LOCKED' || err.code === 'NOT_FOUND' || err.code === 'ALREADY_REVIEWED' || err.code === 'FORBIDDEN')) {
        closeSheet(true);
        toast(errorText(err), 'error');
        if (typeof o.onStale === 'function') o.onStale();
      } else {
        setFormError(errorBox, errorText(err));
      }
    }
  });
  return sheet;
}

/* --------------------------- Petty cash sheets --------------------------- */

function openPettyLedgerSheet() {
  const data = state.claims;
  if (!data) return;
  const month = resolveMonth(data.month || state.claimsMonth);
  const options = (data.areaSuggestions || []).map(function (area) {
    return '<option value="' + esc(area) + '"></option>';
  }).join('');
  const body = '<div class="ot-area-row"><span class="ot-area-label">' + esc(t('monthLabel')) + '</span>' +
      '<strong class="ot-area-value">' + esc(fmtMonth(month)) + '</strong></div>' +
    '<form id="petty-ledger-form" novalidate>' +
      '<label class="field" for="pl-area"><span class="field-label">' + esc(t('pettyArea')) + '</span>' +
        '<span class="input-wrap">' + icon('briefcase', 'input-icon') +
        '<input id="pl-area" class="input has-icon" type="text" maxlength="140" autocomplete="off" list="pl-area-suggestions" ' +
        'placeholder="' + esc(t('pettyAreaPlaceholder')) + '" data-autofocus></span></label>' +
      '<datalist id="pl-area-suggestions">' + options + '</datalist>' +
      '<div class="form-error" id="pl-error" role="alert" hidden></div>' +
    '</form>';
  const footer = '<button type="button" class="btn btn-secondary" data-action="sheet-close">' + esc(t('cancel')) + '</button>' +
    '<button type="submit" form="petty-ledger-form" id="pl-submit" class="btn btn-primary">' +
      icon('plus') + '<span>' + esc(t('pettyCreate')) + '</span></button>';

  const sheet = openSheet({ title: t('pettyNewLedgerTitle'), subtitle: t('pettyNewLedgerSub'), body: body, footer: footer });
  const areaInput = $('#pl-area', sheet.root);
  const errorBox = $('#pl-error', sheet.root);
  const submitBtn = $('#pl-submit', sheet.root);
  const form = $('#petty-ledger-form', sheet.root);
  let saving = false;

  areaInput.addEventListener('input', function () { setFormError(errorBox, ''); });

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (saving) return;
    const area = areaInput.value.trim();
    if (area.length < 2 || area.length > 140) { setFormError(errorBox, t('errArea')); areaInput.focus(); return; }
    setFormError(errorBox, '');
    saving = true;
    setSheetLocked(true);
    setButtonBusy(submitBtn, true, t('saving'));
    try {
      const result = await api('createPettyCash', { area: area, month: month });
      if (!state.token) return;
      closeSheet(true);
      toast(t(result.existed ? 'toastPettyExists' : 'toastPettyCreated'), 'success');
      state.claimsSubTab = 'petty';
      state.claimsMonth = month;
      state.highlightLedger = result.ledgerId || '';
      await refreshClaims(false);
    } catch (err) {
      if (!state.token) return;
      saving = false;
      setSheetLocked(false);
      setButtonBusy(submitBtn, false);
      setFormError(errorBox, errorText(err));
    }
  });
}

function openPettyEntrySheet(ledgerId, entry) {
  const ledger = findLedger(ledgerId);
  if (!ledger) { toast(t('errNotFound'), 'error'); refreshClaims(false); return; }
  if (ledger.status !== 'Open') { toast(t('errLocked'), 'error'); refreshClaims(false); return; }
  const editing = !!entry;
  if (editing && !entry.createdByMe && !isManager()) { toast(t('errForbidden'), 'error'); return; }
  const month = resolveMonth(ledger.month);
  const today = todayKeyKL(serverNow());
  const existingIsExpense = editing && Number(entry.cashOut) > 0;
  let type = editing
    ? (existingIsExpense ? 'out' : 'in')
    : ((ledger.entries || []).length ? 'out' : 'in');
  const defaultDate = editing ? entry.date : (today.slice(0, 7) === month ? today : month + '-01');
  const receiptShown = editing ? existingIsExpense : type === 'out';
  const receiptLabel = editing ? t('pettyReceiptOptional') : t('pettyReceiptRequired');
  const receiptHint = editing ? (entry.receiptId ? t('pettyReceiptKeep') : t('receiptHint')) : t('receiptHint');

  function typeButton(value, labelKey, hintKey) {
    const active = type === value;
    return '<button type="button" class="type-btn' + (active ? ' is-active' : '') + '" data-petty-type="' + value + '" aria-pressed="' + (active ? 'true' : 'false') + '"' + (editing ? ' disabled' : '') + '>' +
      '<strong>' + esc(t(labelKey)) + '</strong><small>' + esc(t(hintKey)) + '</small></button>';
  }

  const body = '<form id="petty-entry-form" novalidate>' +
    '<div class="field"><span class="field-label">' + esc(t('pettyType')) + '</span>' +
      '<div class="type-toggle" id="pe-type">' +
        typeButton('in', 'pettyTypeIn', 'pettyTypeInHint') +
        typeButton('out', 'pettyTypeOut', 'pettyTypeOutHint') +
      '</div></div>' +
    '<label class="field" for="pe-date"><span class="field-label">' + esc(t('pettyDate')) + '</span>' +
      '<input id="pe-date" class="input" type="date" value="' + esc(defaultDate) + '" min="' + esc(monthFirstDay(month)) + '" max="' + esc(monthLastDay(month)) + '"></label>' +
    '<label class="field" for="pe-desc"><span class="field-label">' + esc(t('pettyDesc')) + '</span>' +
      '<input id="pe-desc" class="input" type="text" maxlength="140" autocomplete="off" placeholder="' + esc(t('pettyDescPlaceholder')) + '" value="' + esc(editing ? entry.description : '') + '"></label>' +
    '<label class="field" for="pe-amount"><span class="field-label">' + esc(t('pettyAmount')) + '</span>' +
      '<input id="pe-amount" class="input" type="number" inputmode="decimal" step="0.01" min="0.01" placeholder="0.00" value="' + esc(editing ? fmtNumber(existingIsExpense ? entry.cashOut : entry.cashIn) : '') + '"></label>' +
    '<div id="pe-receipt-wrap"' + (receiptShown ? '' : ' hidden') + '>' +
      receiptPickerHtml('pe', receiptLabel, receiptHint) +
    '</div>' +
    '<div class="form-error" id="pe-error" role="alert" hidden></div>' +
  '</form>';

  const footer = '<button type="button" class="btn btn-secondary" data-action="sheet-close">' + esc(t('cancel')) + '</button>' +
    '<button type="submit" form="petty-entry-form" id="pe-submit" class="btn btn-primary">' +
      icon('check') + '<span>' + esc(t('pettySaveEntry')) + '</span></button>';

  const sheet = openSheet({
    title: editing ? t('pettyEditEntry') : t('pettyAddEntry'),
    subtitle: ledger.area + ' · ' + fmtMonth(month),
    body: body,
    footer: footer
  });

  const form = $('#petty-entry-form', sheet.root);
  const typeWrap = $('#pe-type', sheet.root);
  const receiptWrap = $('#pe-receipt-wrap', sheet.root);
  const dateInput = $('#pe-date', sheet.root);
  const descInput = $('#pe-desc', sheet.root);
  const amountInput = $('#pe-amount', sheet.root);
  const errorBox = $('#pe-error', sheet.root);
  const submitBtn = $('#pe-submit', sheet.root);
  const picker = createReceiptPicker(sheet.root, 'pe', {
    onError: function (message) { setFormError(errorBox, message); }
  });
  let saving = false;

  function syncType() {
    $$('[data-petty-type]', typeWrap).forEach(function (btn) {
      const active = btn.getAttribute('data-petty-type') === type;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    receiptWrap.hidden = type !== 'out';
  }

  if (!editing) {
    typeWrap.addEventListener('click', function (event) {
      const btn = event.target && event.target.closest ? event.target.closest('[data-petty-type]') : null;
      if (!btn) return;
      const next = btn.getAttribute('data-petty-type');
      if (next !== 'in' && next !== 'out') return;
      type = next;
      setFormError(errorBox, '');
      syncType();
    });
  }

  [dateInput, descInput, amountInput].forEach(function (input) {
    input.addEventListener('input', function () { setFormError(errorBox, ''); });
  });

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (saving) return;
    const date = dateInput.value;
    const description = descInput.value.trim();
    const amount = Number(amountInput.value.trim());
    if (!isValidDateInput(date)) { setFormError(errorBox, t('errDate')); dateInput.focus(); return; }
    if (date.slice(0, 7) !== month) { setFormError(errorBox, t('errDateInMonth', { month: fmtMonth(month) })); dateInput.focus(); return; }
    if (description.length < 2 || description.length > 140) { setFormError(errorBox, t('errDescription')); descInput.focus(); return; }
    if (!isFinite(amount) || amount <= 0 || amount > 1000000) { setFormError(errorBox, t('errAmount')); amountInput.focus(); return; }
    if (picker.isBusy()) { setFormError(errorBox, t('errPhotoBusy')); return; }
    const picked = picker.get();
    if (!editing && type === 'out' && !picked) { setFormError(errorBox, t('errReceiptRequired')); return; }

    const rounded = Math.round(amount * 100) / 100;
    const payload = editing
      ? { entryId: entry.id, date: date, description: description, amount: rounded }
      : { ledgerId: ledger.id, type: type, date: date, description: description, amount: rounded };
    if (picked) payload.receipt = { fileName: picked.fileName, mimeType: picked.mimeType, dataBase64: picked.dataBase64 };

    setFormError(errorBox, '');
    saving = true;
    setSheetLocked(true);
    setButtonBusy(submitBtn, true, t('saving'));
    try {
      await api(editing ? 'updatePettyCashEntry' : 'addPettyCashEntry', payload);
      if (!state.token) return;
      closeSheet(true);
      toast(t('toastPettyEntrySaved'), 'success');
      state.highlightLedger = ledger.id;
      await refreshClaims(false);
    } catch (err) {
      if (!state.token) return;
      saving = false;
      setSheetLocked(false);
      setButtonBusy(submitBtn, false);
      if (err.code === 'LOCKED' || err.code === 'NOT_FOUND' || err.code === 'FORBIDDEN') {
        closeSheet(true);
        toast(errorText(err), 'error');
        refreshClaims(false);
      } else {
        setFormError(errorBox, errorText(err));
      }
    }
  });
}

function confirmPettySubmit(ledgerId) {
  const ledger = findLedger(ledgerId);
  if (!ledger) { toast(t('errNotFound'), 'error'); refreshClaims(false); return; }
  if (ledger.status !== 'Open') { toast(t('errLocked'), 'error'); refreshClaims(false); return; }
  const entries = ledger.entries || [];
  if (!entries.length) { toast(t('errValidation'), 'error'); return; }
  openConfirmDialog({
    icon: 'check-circle',
    title: t('pettySubmitTitle'),
    text: t('pettySubmitText', { area: ledger.area, count: entries.length, balance: fmtMoney(ledger.balance) }),
    confirmText: t('pettySubmit'),
    onStale: function () { refreshClaims(false); },
    onConfirm: async function () {
      await api('setPettyCashStatus', { ledgerId: ledger.id, status: 'Submitted' });
      if (!state.token) return false;
      closeSheet(true);
      toast(t('toastPettySubmitted'), 'success');
      state.highlightLedger = ledger.id;
      afterQueueReview('pettycash');
      return true;
    }
  });
}

function confirmPettyReopen(ledgerId) {
  if (!isManager()) return;
  const ledger = findLedger(ledgerId);
  if (!ledger) { toast(t('errNotFound'), 'error'); refreshClaims(false); return; }
  if (ledger.status === 'Open') return;
  openConfirmDialog({
    icon: 'refresh',
    title: t('pettyReopenTitle'),
    text: t('pettyReopenText'),
    confirmText: t('pettyReopen'),
    confirmIcon: 'refresh',
    onStale: function () { refreshClaims(false); },
    onConfirm: async function () {
      await api('setPettyCashStatus', { ledgerId: ledger.id, status: 'Open' });
      if (!state.token) return false;
      closeSheet(true);
      toast(t('toastPettyReopened'), 'success');
      state.highlightLedger = ledger.id;
      afterQueueReview('pettycash');
      return true;
    }
  });
}

function confirmPettyReceive(ledgerId) {
  if (!isManager()) return;
  const ledger = findLedger(ledgerId);
  const homeItem = !ledger
    ? ((state.home && state.home.pendingApprovals) || []).filter(function (x) { return x.kind === 'pettycash' && x.id === ledgerId; })[0]
    : null;
  const info = ledger || homeItem;
  if (!info) { toast(t('errNotFound'), 'error'); refreshClaims(false); return; }
  if (ledger && ledger.status !== 'Submitted') { toast(t('errLocked'), 'error'); refreshClaims(false); return; }
  openConfirmDialog({
    icon: 'check-circle',
    title: t('pettyReceiveTitle'),
    text: t('pettyReceiveText', { area: info.area, balance: fmtMoney(info.balance) }),
    confirmText: t('pettyReceive'),
    onStale: function () { afterQueueReview('pettycash'); },
    onConfirm: async function () {
      await api('setPettyCashStatus', { ledgerId: ledgerId, status: 'Closed' });
      if (!state.token) return false;
      closeSheet(true);
      toast(t('toastPettyReceived'), 'success');
      if (ledger) state.highlightLedger = ledgerId;
      afterQueueReview('pettycash');
      return true;
    }
  });
}

function confirmPettyEntryDelete(entryId) {
  const found = findLedgerEntry(entryId);
  if (!found) { toast(t('errNotFound'), 'error'); refreshClaims(false); return; }
  const entry = found.entry;
  const amount = Number(entry.cashOut) > 0 ? fmtMoney(entry.cashOut) : fmtMoney(entry.cashIn);
  openConfirmDialog({
    icon: 'trash',
    danger: true,
    title: t('pettyDeleteTitle'),
    text: t('pettyDeleteText', { desc: entry.description, amount: amount }),
    confirmText: t('delete'),
    onStale: function () { refreshClaims(false); },
    onConfirm: async function () {
      await api('deletePettyCashEntry', { entryId: entryId });
      if (!state.token) return false;
      closeSheet(true);
      toast(t('toastPettyEntryDeleted'), 'success');
      refreshClaims(false);
      return true;
    }
  });
}

/* --------------------------- Personal claim sheets --------------------------- */

function openClaimSheet(claim) {
  if (!state.claims) return;
  const editing = !!claim;
  if (editing) {
    if (!claim.createdByMe) { toast(t('errForbidden'), 'error'); return; }
    if (claim.status !== 'Draft') { toast(t('errLocked'), 'error'); refreshClaims(false); return; }
  }
  const today = todayKeyKL(serverNow());
  const dateValue = editing ? claim.date : today;
  let category = editing && CLAIM_CATEGORIES.indexOf(claim.category) !== -1 ? claim.category : CLAIM_CATEGORIES[0];
  const hasExistingReceipt = editing && !!claim.receiptId;
  const receiptLabel = editing ? t('claimReceiptReplace') : t('claimReceiptRequired');
  const receiptHint = hasExistingReceipt ? t('claimReceiptKeep') : t('receiptHint');

  function categoryBtn(value) {
    const active = category === value;
    return '<button type="button" class="type-btn cat-btn' + (active ? ' is-active' : '') + '" data-claim-category="' + esc(value) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
      '<strong>' + esc(claimCategoryLabel(value)) + '</strong></button>';
  }

  const body = '<form id="claim-form" novalidate>' +
    '<label class="field" for="cl-date"><span class="field-label">' + esc(t('claimDate')) + '</span>' +
      '<input id="cl-date" class="input" type="date" value="' + esc(dateValue) + '">' +
      '<p class="field-hint">' + esc(t('claimDateHint')) + '</p></label>' +
    '<div class="field"><span class="field-label">' + esc(t('claimCategory')) + '</span>' +
      '<div class="choice-grid three" id="cl-cats">' + CLAIM_CATEGORIES.map(categoryBtn).join('') + '</div></div>' +
    '<label class="field" for="cl-desc"><span class="field-label">' + esc(t('claimDesc')) + '</span>' +
      '<textarea id="cl-desc" class="textarea" maxlength="140" placeholder="' + esc(t('claimDescPlaceholder')) + '">' + esc(editing ? claim.description : '') + '</textarea></label>' +
    '<label class="field" for="cl-amount"><span class="field-label">' + esc(t('claimAmount')) + '</span>' +
      '<input id="cl-amount" class="input" type="number" inputmode="decimal" step="0.01" min="0.01" placeholder="0.00" value="' + esc(editing ? fmtNumber(claim.amount) : '') + '"></label>' +
    receiptPickerHtml('cl', receiptLabel, receiptHint) +
    '<div class="form-error" id="cl-error" role="alert" hidden></div>' +
  '</form>';

  const footer = '<button type="button" class="btn btn-secondary" data-action="sheet-close">' + esc(t('cancel')) + '</button>' +
    '<button type="submit" form="claim-form" id="cl-submit" class="btn btn-primary">' +
      icon('check') + '<span>' + esc(editing ? t('claimSaveEdit') : t('claimSave')) + '</span></button>';

  const sheet = openSheet({
    title: editing ? t('claimEditTitle') : t('claimNewTitle'),
    subtitle: t('claimSheetSub'),
    body: body,
    footer: footer
  });

  const form = $('#claim-form', sheet.root);
  const dateInput = $('#cl-date', sheet.root);
  const catsWrap = $('#cl-cats', sheet.root);
  const descInput = $('#cl-desc', sheet.root);
  const amountInput = $('#cl-amount', sheet.root);
  const errorBox = $('#cl-error', sheet.root);
  const submitBtn = $('#cl-submit', sheet.root);
  const picker = createReceiptPicker(sheet.root, 'cl', {
    onError: function (message) { setFormError(errorBox, message); }
  });
  let saving = false;

  catsWrap.addEventListener('click', function (event) {
    const btn = event.target && event.target.closest ? event.target.closest('[data-claim-category]') : null;
    if (!btn) return;
    const next = btn.getAttribute('data-claim-category');
    if (CLAIM_CATEGORIES.indexOf(next) === -1) return;
    category = next;
    $$('[data-claim-category]', catsWrap).forEach(function (b) {
      const active = b.getAttribute('data-claim-category') === category;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    setFormError(errorBox, '');
  });
  [dateInput, descInput, amountInput].forEach(function (input) {
    input.addEventListener('input', function () { setFormError(errorBox, ''); });
  });

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (saving) return;
    const date = dateInput.value;
    const description = descInput.value.trim();
    const amount = Number(amountInput.value.trim());
    if (!isValidDateInput(date)) { setFormError(errorBox, t('errDate')); dateInput.focus(); return; }
    if (description.length < 2 || description.length > 140) { setFormError(errorBox, t('errDescription')); descInput.focus(); return; }
    if (!isFinite(amount) || amount <= 0 || amount > 1000000) { setFormError(errorBox, t('errAmount')); amountInput.focus(); return; }
    if (picker.isBusy()) { setFormError(errorBox, t('errPhotoBusy')); return; }
    const picked = picker.get();
    if (!editing && !picked) { setFormError(errorBox, t('errReceiptRequired')); return; }

    const payload = { date: date, category: category, description: description, amount: Math.round(amount * 100) / 100 };
    if (editing) payload.claimId = claim.id;
    if (picked) payload.receipt = { fileName: picked.fileName, mimeType: picked.mimeType, dataBase64: picked.dataBase64 };

    setFormError(errorBox, '');
    saving = true;
    setSheetLocked(true);
    setButtonBusy(submitBtn, true, t('saving'));
    try {
      await api('saveClaim', payload);
      if (!state.token) return;
      closeSheet(true);
      toast(t(editing ? 'toastClaimUpdated' : 'toastClaimSaved'), 'success');
      if (!editing) state.claimsMonth = date.slice(0, 7);
      invalidateHome();
      await refreshClaims(false);
    } catch (err) {
      if (!state.token) return;
      saving = false;
      setSheetLocked(false);
      setButtonBusy(submitBtn, false);
      if (err.code === 'LOCKED' || err.code === 'NOT_FOUND' || err.code === 'FORBIDDEN') {
        closeSheet(true);
        toast(errorText(err), 'error');
        refreshClaims(false);
      } else {
        setFormError(errorBox, errorText(err));
      }
    }
  });
}

function confirmClaimDelete(claimId) {
  const claim = findClaim(claimId);
  if (!claim) { toast(t('errNotFound'), 'error'); refreshClaims(false); return; }
  openConfirmDialog({
    icon: 'trash',
    danger: true,
    title: t('claimDeleteTitle'),
    text: t('claimDeleteText', { desc: claim.description, amount: fmtMoney(claim.amount) }),
    confirmText: t('delete'),
    onStale: function () { refreshClaims(false); },
    onConfirm: async function () {
      await api('deleteClaim', { claimId: claimId });
      if (!state.token) return false;
      closeSheet(true);
      toast(t('toastClaimDeleted'), 'success');
      invalidateHome();
      refreshClaims(false);
      return true;
    }
  });
}

function confirmClaimsSubmitMonth() {
  const data = state.claims;
  if (!data) return;
  const month = resolveMonth(data.month || state.claimsMonth);
  const drafts = (data.claims || []).filter(function (c) { return isOwnClaim(c) && c.status === 'Draft'; });
  if (!drafts.length) return;
  const total = drafts.reduce(function (sum, c) { return sum + (Number(c.amount) || 0); }, 0);
  openConfirmDialog({
    icon: 'check-circle',
    title: t('claimSubmitTitle'),
    text: t('claimSubmitText', { count: drafts.length, amount: fmtMoney(total), month: fmtMonth(month) }),
    confirmText: t('claimSubmit'),
    onStale: function () { refreshClaims(false); },
    onConfirm: async function () {
      const result = await api('submitClaimsMonth', { month: month });
      if (!state.token) return false;
      closeSheet(true);
      toast(t('toastClaimsSubmitted', { count: result.count }), 'success');
      afterQueueReview('claim');
      return true;
    }
  });
}

/* ------------------------------ HR claim review ------------------------------ */

function openClaimReviewSheet(claim, decision) {
  if (!isManager() || !claim) return;
  const approving = decision === 'Approved';
  const title = approving ? t('claimApproveTitle') : t('claimRejectTitle');
  const subtitle = approving ? t('claimApproveSub') : t('claimRejectSub');
  const banner = approving ? t('claimApproveBanner') : t('claimRejectBanner');

  const body = '<div class="decision-banner ' + (approving ? 'approve' : 'reject') + '">' +
      icon(approving ? 'check-circle' : 'alert') + '<span>' + esc(banner) + '</span></div>' +
    '<div class="review-summary">' +
      '<div class="review-top">' +
        '<div class="avatar">' + esc(initials(claim.staffName || claim.staffId)) + '</div>' +
        '<div class="approval-who"><h3>' + esc(claim.staffName || claim.staffId) + '</h3>' +
          '<p>' + esc(claim.staffId) + ' · ' + esc(t('claimExpenseItem')) + '</p></div>' +
        '<strong class="review-amount">' + esc(fmtMoney(claim.amount)) + '</strong>' +
      '</div>' +
      '<div class="review-grid">' +
        '<div class="review-row"><span>' + esc(t('claimDate')) + '</span><strong>' + esc(fmtDate(claim.date)) + '</strong></div>' +
        '<div class="review-row"><span>' + esc(t('claimCategory')) + '</span><strong>' + esc(claimCategoryLabel(claim.category)) + '</strong></div>' +
      '</div>' +
      '<div class="review-block"><span>' + esc(t('claimDesc')) + '</span><p>' + esc(claim.description) + '</p></div>' +
      '<div class="review-receipt">' +
        (claim.receiptId
          ? '<span class="receipt-none is-on">' + icon('receipt') + esc(t('receiptOnFile')) + '</span>'
          : '<span class="receipt-none">' + icon('receipt') + esc(t('claimNoReceipt')) + '</span>') +
      '</div>' +
    '</div>' +
    '<form id="claim-review-form" novalidate>' +
      '<label class="field" for="cr-comment"><span class="field-label">' + esc(t('claimReviewComment')) + '</span>' +
        '<textarea id="cr-comment" class="textarea" maxlength="500" placeholder="' + esc(t('claimCommentPlaceholder')) + '"></textarea></label>' +
      '<div class="form-error" id="cr-error" role="alert" hidden></div>' +
    '</form>';

  const footer = '<button type="button" class="btn btn-secondary" data-action="sheet-close">' + esc(t('cancel')) + '</button>' +
    '<button type="submit" form="claim-review-form" id="cr-submit" class="btn ' + (approving ? 'btn-primary' : 'btn-danger') + '">' +
      icon(approving ? 'check' : 'x') + '<span>' + esc(approving ? t('claimConfirmApprove') : t('claimConfirmReject')) + '</span></button>';

  const sheet = openSheet({ title: title, subtitle: subtitle, body: body, footer: footer });
  const form = $('#claim-review-form', sheet.root);
  const commentInput = $('#cr-comment', sheet.root);
  const errorBox = $('#cr-error', sheet.root);
  const submitBtn = $('#cr-submit', sheet.root);
  let saving = false;

  commentInput.addEventListener('input', function () { setFormError(errorBox, ''); });

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (saving) return;
    const comment = commentInput.value.trim();
    if (comment.length > 500) { setFormError(errorBox, t('errComment')); commentInput.focus(); return; }
    setFormError(errorBox, '');
    saving = true;
    setSheetLocked(true);
    setButtonBusy(submitBtn, true, t('saving'));
    try {
      await api('reviewClaim', { claimId: claim.id, decision: decision, comment: comment });
      if (!state.token) return;
      closeSheet(true);
      toast(t(approving ? 'toastClaimApproved' : 'toastClaimRejected'), 'success');
      afterQueueReview('claim');
    } catch (err) {
      if (!state.token) return;
      saving = false;
      setSheetLocked(false);
      setButtonBusy(submitBtn, false);
      if (err.code === 'ALREADY_REVIEWED' || err.code === 'NOT_FOUND' || err.code === 'CANNOT_REVIEW_OWN' || err.code === 'FORBIDDEN') {
        closeSheet(true);
        toast(errorText(err), 'error');
        afterQueueReview('claim');
      } else {
        setFormError(errorBox, errorText(err));
      }
    }
  });
}

// Works from the Claims tab list and from the Home "Pending HR action" cards.
async function handleClaimReviewClick(claimId, decision) {
  if (!isManager()) return;
  if (decision !== 'Approved' && decision !== 'Rejected') return;

  const cached = findClaim(claimId);
  if (cached) {
    if (cached.createdByMe) { toast(t('errCannotReviewOwn'), 'error'); return; }
    if (cached.status !== 'Submitted') { toast(t('errAlreadyReviewed'), 'error'); refreshClaims(false); return; }
    openClaimReviewSheet(cached, decision);
    return;
  }

  const homeItem = ((state.home && state.home.pendingApprovals) || []).filter(function (x) {
    return x.kind === 'claim' && x.id === claimId;
  })[0];
  if (!homeItem) { toast(t('errNotFound'), 'error'); return; }
  if (normalizeId(homeItem.staffId) === selfStaffId()) { toast(t('errCannotReviewOwn'), 'error'); return; }

  let claim = {
    id: homeItem.id, staffId: homeItem.staffId, staffName: homeItem.staffName, date: homeItem.date,
    month: homeItem.month, category: homeItem.category, description: homeItem.description,
    amount: homeItem.amount, receiptId: '', createdByMe: false, status: 'Submitted'
  };
  const month = MONTH_RE.test(homeItem.month || '') ? homeItem.month : currentMonthKey();
  try {
    const data = await api('getClaims', { month: month });
    if (!state.token) return;
    const full = (data.claims || []).filter(function (c) { return c.id === claimId; })[0];
    if (!full) { toast(t('errNotFound'), 'error'); return; }
    if (full.createdByMe) { toast(t('errCannotReviewOwn'), 'error'); return; }
    if (full.status !== 'Submitted') {
      toast(t('errAlreadyReviewed'), 'error');
      if (state.tab === 'home') loadTab('home', { soft: false });
      return;
    }
    claim = full;
  } catch (err) {
    // Fall back to the Home summary item so HR can still try the review.
  }
  openClaimReviewSheet(claim, decision);
}

/* --------------------------------------------------------------------------
   10. LEAVE VIEW — balances, requests, apply / cancel / HR review
   -------------------------------------------------------------------------- */
function findLeaveById(leaveId) {
  const data = state.leave;
  if (!data) return null;
  const pending = data.pendingForHr || [];
  for (let i = 0; i < pending.length; i++) if (pending[i].id === leaveId) return pending[i];
  const requests = data.requests || [];
  for (let j = 0; j < requests.length; j++) if (requests[j].id === leaveId) return requests[j];
  return null;
}

function findPendingLeave(leaveId) {
  const data = state.leave;
  const pending = (data && data.pendingForHr) || [];
  for (let i = 0; i < pending.length; i++) if (pending[i].id === leaveId) return pending[i];
  return null;
}

// Balances of the applicant: pendingForHr rows carry the latest staff balances;
// for a staff member's own request the signed-in balances are the same person.
function leaveApplicantBalances(r) {
  if (r && r.balances) return r.balances;
  if (r && r.createdByMe && state.leave && state.leave.balances) return state.leave.balances;
  return null;
}

function leaveBalanceLineHtml(leaveType, days) {
  const balances = (state.leave && state.leave.balances) || { annual: 0, medical: 0 };
  const typeLabel = leaveTypeLabel(leaveType);
  if (BALANCE_LEAVE_TYPES.indexOf(leaveType) === -1) {
    return '<p class="record-note">' + icon('info') + '<span>' + esc(t('leaveNonBalanceNote', { type: typeLabel })) + '</span></p>';
  }
  const isAnnual = leaveType === 'Annual';
  const bal = Number(isAnnual ? balances.annual : balances.medical) || 0;
  const enough = !(days > bal + 0.000001);
  return '<p class="record-note' + (enough ? ' ok' : ' bad') + '">' + icon(isAnnual ? 'calendar' : 'alert') + '<span>' +
      esc(t('leaveMyBalanceFor', { type: typeLabel, days: fmtNumber(bal) })) + '</span></p>' +
    (enough ? '' : '<div class="notice notice-warn">' + icon('alert') + '<span>' + esc(t('leaveBalanceNotEnough', { type: typeLabel })) + '</span></div>');
}

function leaveDetailHtml(r) {
  if (r.status === 'Submitted') {
    return '<p class="record-note warn">' + icon('clock') + '<span>' + esc(t('leaveStatusSubmittedNote')) + '</span></p>';
  }
  if (r.status === 'Cancelled') {
    return '<p class="record-note subtle">' + icon('x') + '<span>' + esc(t('leaveDetailCancelled')) + '</span></p>';
  }
  let html = '';
  if (r.status === 'Approved') {
    if (Number(r.balanceDeducted) > 0) {
      html += '<p class="record-note ok">' + icon('check-circle') + '<span>' +
        esc(t('leaveDetailBalance', { type: leaveTypeLabel(r.balanceType || r.leaveType), days: fmtNumber(r.balanceDeducted) })) + '</span></p>';
    } else if (r.unpaid) {
      html += '<p class="record-note bad">' + icon('alert') + '<span>' + esc(t('leaveDetailUnpaid')) + '</span></p>';
    } else {
      html += '<p class="record-note ok">' + icon('check-circle') + '<span>' + esc(t('leaveDetailNoBalance')) + '</span></p>';
    }
  }
  if ((r.status === 'Approved' || r.status === 'Rejected') && r.reviewedAt) {
    html += '<p class="record-note">' + icon('shield') + '<span>' +
      esc(t('leaveRecordedOn', { name: r.reviewedByName || r.reviewedBy || '', date: fmtDateTime(r.reviewedAt) })) + '</span></p>';
    if (r.reviewComment) {
      html += '<p class="review-comment"><strong>' + esc(t('claimReviewComment')) + '</strong><span>' + esc(r.reviewComment) + '</span></p>';
    }
  }
  return html;
}

function leaveCardHtml(r, opts) {
  const o = opts || {};
  let extra = '';
  if (o.showBalances) {
    const b = leaveApplicantBalances(r) || { annual: 0, medical: 0 };
    extra += '<p class="record-note subtle leave-bal-note">' + icon('wallet') + '<span>' + esc(t('leaveStaffBalances')) + ': ' +
      esc(t('leaveStaffBalNow', { annual: fmtNumber(b.annual), medical: fmtNumber(b.medical) })) + '</span></p>';
  }
  return '<article class="card leave-card" data-leave-id="' + esc(r.id) + '">' +
    '<div class="leave-head">' +
      '<div class="leave-head-main">' +
        '<span class="cat-chip leave-type-chip">' + icon('calendar') + esc(leaveTypeLabel(r.leaveType)) + '</span>' +
        (o.showStaff ? '<p class="leave-staff">' + icon('user') + '<span>' + esc(r.staffName || r.staffId) + ' · ' + esc(r.staffId) + '</span></p>' : '') +
      '</div>' +
      statusBadgeHtml(r.status) +
    '</div>' +
    '<div class="leave-days-row">' +
      '<strong class="leave-days-num">' + esc(fmtNumber(r.days)) + '</strong>' +
      '<span class="leave-days-unit">' + esc(t('leaveDays')) + '</span>' +
      '<span class="leave-range">' + icon('calendar') +
        esc(fmtDate(r.dateFrom, { weekday: 'short', day: 'numeric', month: 'short' })) + ' – ' +
        esc(fmtDate(r.dateTo, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })) + '</span>' +
    '</div>' +
    '<p class="leave-reason"><strong>' + esc(t('reasonLabel')) + '</strong>' + esc(r.reason) + '</p>' +
    extra + leaveDetailHtml(r) +
    (o.actions ? '<div class="card-actions">' + o.actions + '</div>' : '') +
  '</article>';
}

function leavePrintActionHtml(r) {
  return '<button type="button" class="btn btn-secondary btn-sm" data-action="leave-print" data-leave-id="' + esc(r.id) + '">' +
    icon('printer') + '<span>' + esc(t('leavePrint')) + '</span></button>';
}

function leaveReviewActionsHtml(r) {
  return '<button type="button" class="btn btn-danger-soft btn-sm" data-action="leave-review" data-leave-id="' + esc(r.id) + '" data-decision="Rejected">' +
      icon('x') + '<span>' + esc(t('leaveReject')) + '</span></button>' +
    '<button type="button" class="btn btn-primary btn-sm" data-action="leave-review" data-leave-id="' + esc(r.id) + '" data-decision="Approved">' +
      icon('check') + '<span>' + esc(t('leaveProcess')) + '</span></button>';
}

function renderLeave() {
  const main = $('#main-content');
  const data = state.leave;
  if (!main || !data) return;
  renderUserChrome();
  const bal = data.balances || { annual: 0, medical: 0 };
  const isHr = !!data.isHr;
  const requests = data.requests || [];
  const pending = data.pendingForHr || [];
  const own = requests.filter(function (r) { return r.createdByMe; });

  const balancesHtml = '<section class="card leave-balances">' +
    '<h2 class="leave-bal-title">' + esc(t('leaveBalancesTitle')) + '</h2>' +
    '<div class="stat-grid two">' +
      statTileHtml(t('leaveBalAnnual'), fmtNumber(bal.annual) + ' ' + t('leaveDays')) +
      statTileHtml(t('leaveBalMedical'), fmtNumber(bal.medical) + ' ' + t('leaveDays')) +
    '</div>' +
    '<p class="leave-bal-note">' + icon('info') + '<span>' + esc(t('leaveBalNote')) + '</span></p>' +
  '</section>';

  const actionBar = '<div class="action-bar">' +
    '<button type="button" class="btn btn-primary btn-sm" data-action="leave-apply">' + icon('plus') + '<span>' + esc(t('leaveApply')) + '</span></button>' +
    '<button type="button" class="btn btn-secondary btn-sm" data-action="leave-print-blank">' + icon('printer') + '<span>' + esc(t('leavePrintForm')) + '</span></button>' +
  '</div>';

  let sections = '';

  if (isHr) {
    const pendingHtml = pending.length
      ? '<div class="list-stack">' + pending.map(function (r) {
          return leaveCardHtml(r, {
            showStaff: true,
            showBalances: true,
            actions: leaveReviewActionsHtml(r) + leavePrintActionHtml(r)
          });
        }).join('') + '</div>'
      : emptyCard('check-circle', t('leavePendingEmptyTitle'), t('leavePendingEmptyText'));
    sections += '<section class="section">' +
      '<div class="section-head"><h2 class="section-title">' + esc(t('leavePendingTitle')) + '</h2>' +
      '<span class="count-pill accent">' + esc(String(pending.length)) + '</span></div>' +
      '<p class="section-caption">' + esc(t('leavePendingSub')) + '</p>' +
      pendingHtml +
    '</section>';

    const allHtml = requests.length
      ? '<div class="list-stack">' + requests.map(function (r) {
          let actions = '';
          if (r.createdByMe && r.status === 'Submitted') {
            actions += '<button type="button" class="btn btn-danger-soft btn-sm" data-action="leave-cancel" data-leave-id="' + esc(r.id) + '">' +
              icon('x') + '<span>' + esc(t('leaveCancel')) + '</span></button>';
          }
          actions += leavePrintActionHtml(r);
          return leaveCardHtml(r, {
            showStaff: true,
            showBalances: false,
            actions: actions
          });
        }).join('') + '</div>'
      : emptyCard('calendar', t('leaveNoAllTitle'), t('leaveNoAllText'));
    sections += '<section class="section">' +
      '<div class="section-head"><h2 class="section-title">' + esc(t('leaveAllRequests')) + '</h2>' +
      '<span class="count-pill">' + esc(String(requests.length)) + '</span></div>' +
      allHtml +
    '</section>';
  } else {
    const ownHtml = own.length
      ? '<div class="list-stack">' + own.map(function (r) {
          let actions = '';
          if (r.status === 'Submitted') {
            actions += '<button type="button" class="btn btn-danger-soft btn-sm" data-action="leave-cancel" data-leave-id="' + esc(r.id) + '">' +
              icon('x') + '<span>' + esc(t('leaveCancel')) + '</span></button>';
          }
          actions += leavePrintActionHtml(r);
          return leaveCardHtml(r, { showStaff: false, showBalances: false, actions: actions });
        }).join('') + '</div>'
      : emptyCard('calendar', t('leaveNoRequestsTitle'), t('leaveNoRequestsText'));
    sections += '<section class="section">' +
      '<div class="section-head"><h2 class="section-title">' + esc(t('leaveMyRequests')) + '</h2>' +
      '<span class="count-pill">' + esc(String(own.length)) + '</span></div>' +
      ownHtml +
    '</section>';
  }

  main.innerHTML = '<div class="view">' +
    '<div class="page-intro">' +
      '<p class="eyebrow">' + esc(t('leaveSub')) + '</p>' +
      '<h1>' + esc(t('leaveTitle')) + '</h1>' +
    '</div>' +
    balancesHtml +
    actionBar +
    sections +
  '</div>';
}

/* ------------------------------ Apply sheet ------------------------------ */

function openLeaveApplySheet() {
  const data = state.leave;
  if (!data) return;
  const today = todayKeyKL(serverNow());
  let leaveType = LEAVE_TYPES[0];
  let fromValue = today;
  let toValue = today;

  function typeBtn(value) {
    return '<button type="button" class="type-btn leave-type-btn" data-leave-type="' + esc(value) + '" aria-pressed="' +
      (leaveType === value ? 'true' : 'false') + '">' +
      icon(value === 'Annual' ? 'calendar' : value === 'Medical' ? 'shield' : 'user') +
      '<strong>' + esc(leaveTypeLabel(value)) + '</strong></button>';
  }

  const body = '<form id="leave-apply-form" novalidate>' +
      '<div class="field"><span class="field-label">' + esc(t('leaveType')) + '</span>' +
        '<div class="type-toggle leave-type-toggle" id="la-types">' +
          LEAVE_TYPES.map(typeBtn).join('') +
        '</div></div>' +
      '<div class="form-grid-2">' +
        '<label class="field" for="la-from"><span class="field-label">' + esc(t('leaveFrom')) + '</span>' +
          '<input id="la-from" class="input" type="date" value="' + esc(fromValue) + '"></label>' +
        '<label class="field" for="la-to"><span class="field-label">' + esc(t('leaveTo')) + '</span>' +
          '<input id="la-to" class="input" type="date" value="' + esc(toValue) + '"></label>' +
      '</div>' +
      '<div class="leave-days-box"><span class="field-label">' + esc(t('leaveTotalDays')) + '</span>' +
        '<strong class="leave-days-readout" id="la-days" aria-live="polite"></strong></div>' +
      '<div id="la-balance-box" aria-live="polite"></div>' +
      '<label class="field" for="la-reason"><span class="field-label">' + esc(t('leaveReason')) + '</span>' +
        '<textarea id="la-reason" class="textarea" maxlength="500" placeholder="' + esc(t('leaveReasonPlaceholder')) + '"></textarea></label>' +
      '<p class="field-hint">' + esc(t('leaveApplyNote')) + '</p>' +
      '<div class="form-error" id="la-error" role="alert" hidden></div>' +
    '</form>';

  const footer = '<button type="button" class="btn btn-secondary" data-action="sheet-close">' + esc(t('cancel')) + '</button>' +
    '<button type="submit" form="leave-apply-form" id="la-submit" class="btn btn-primary">' +
      icon('check') + '<span>' + esc(t('leaveSubmit')) + '</span></button>';

  const sheet = openSheet({ title: t('leaveApplyTitle'), subtitle: t('leaveApplySub'), body: body, footer: footer });
  const form = $('#leave-apply-form', sheet.root);
  const typesWrap = $('#la-types', sheet.root);
  const fromInput = $('#la-from', sheet.root);
  const toInput = $('#la-to', sheet.root);
  const daysEl = $('#la-days', sheet.root);
  const balanceBox = $('#la-balance-box', sheet.root);
  const reasonInput = $('#la-reason', sheet.root);
  const errorBox = $('#la-error', sheet.root);
  const submitBtn = $('#la-submit', sheet.root);
  let saving = false;

  function syncDays() {
    const f = fromInput.value;
    const tt = toInput.value;
    const okDates = isValidDateInput(f) && isValidDateInput(tt);
    const days = okDates ? leaveDaysBetween(f, tt) : 0;
    if (days > 0) {
      daysEl.textContent = t('leaveDaysCount', { days: fmtNumber(days) });
      daysEl.classList.remove('is-invalid');
    } else {
      daysEl.textContent = '—';
      daysEl.classList.add('is-invalid');
    }
    balanceBox.innerHTML = leaveBalanceLineHtml(leaveType, Math.max(0, days));
  }

  function syncTypes() {
    $$('[data-leave-type]', typesWrap).forEach(function (btn) {
      const active = btn.getAttribute('data-leave-type') === leaveType;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  typesWrap.addEventListener('click', function (event) {
    const btn = event.target && event.target.closest ? event.target.closest('[data-leave-type]') : null;
    if (!btn) return;
    const next = btn.getAttribute('data-leave-type');
    if (LEAVE_TYPES.indexOf(next) === -1) return;
    leaveType = next;
    setFormError(errorBox, '');
    syncTypes();
    syncDays();
  });
  [fromInput, toInput].forEach(function (input) {
    input.addEventListener('input', function () { setFormError(errorBox, ''); syncDays(); });
    input.addEventListener('change', function () { setFormError(errorBox, ''); syncDays(); });
  });
  reasonInput.addEventListener('input', function () { setFormError(errorBox, ''); });

  syncTypes();
  syncDays();

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (saving) return;
    const dateFrom = fromInput.value;
    const dateTo = toInput.value;
    const reason = reasonInput.value.trim();
    if (LEAVE_TYPES.indexOf(leaveType) === -1) { setFormError(errorBox, t('errLeaveType')); return; }
    if (!isValidDateInput(dateFrom) || !isValidDateInput(dateTo)) {
      setFormError(errorBox, t('errLeaveDates'));
      (isValidDateInput(dateFrom) ? toInput : fromInput).focus();
      return;
    }
    const days = leaveDaysBetween(dateFrom, dateTo);
    if (!(days >= 1)) { setFormError(errorBox, t('errLeaveDates')); toInput.focus(); return; }
    if (days > 365) { setFormError(errorBox, t('errLeaveTooLong')); toInput.focus(); return; }
    if (reason.length < 2 || reason.length > 500) { setFormError(errorBox, t('errReason')); reasonInput.focus(); return; }

    setFormError(errorBox, '');
    saving = true;
    setSheetLocked(true);
    setButtonBusy(submitBtn, true, t('saving'));
    try {
      await api('applyLeave', { leaveType: leaveType, dateFrom: dateFrom, dateTo: dateTo, reason: reason });
      if (!state.token) return;
      closeSheet(true);
      toast(t('toastLeaveSent'), 'success');
      invalidateHome();
      if (state.tab === 'leave') await refreshLeave();
    } catch (err) {
      if (!state.token) return;
      saving = false;
      setSheetLocked(false);
      setButtonBusy(submitBtn, false);
      setFormError(errorBox, errorText(err));
      if (err.code === 'LEAVE_OVERLAP') syncDays();
    }
  });
}

function confirmLeaveCancel(leaveId) {
  const r = findLeaveById(leaveId);
  if (!r) { toast(t('errNotFound'), 'error'); if (state.tab === 'leave') refreshLeave(); return; }
  if (!r.createdByMe) { toast(t('errForbidden'), 'error'); return; }
  if (r.status !== 'Submitted') { toast(t('errLocked'), 'error'); if (state.tab === 'leave') refreshLeave(); return; }
  openConfirmDialog({
    icon: 'calendar',
    danger: true,
    title: t('leaveCancelTitle'),
    text: t('leaveCancelText', {
      type: leaveTypeLabel(r.leaveType),
      days: fmtNumber(r.days) + ' ' + t('leaveDays'),
      range: fmtDate(r.dateFrom) + ' – ' + fmtDate(r.dateTo)
    }),
    confirmText: t('leaveCancel'),
    onStale: function () { if (state.tab === 'leave') refreshLeave(); },
    onConfirm: async function () {
      await api('cancelLeave', { leaveId: leaveId });
      if (!state.token) return false;
      closeSheet(true);
      toast(t('toastLeaveCancelled'), 'success');
      invalidateHome();
      if (state.tab === 'leave') await refreshLeave();
      return true;
    }
  });
}

/* --------------------------- HR review sheet --------------------------- */

// Records from Home may be out of date and have no balances, so always resolve
// the request against a fresh getLeave when it is not in the pending queue.
async function handleLeaveReviewClick(leaveId, decision) {
  if (!isManager()) return;
  if (decision !== 'Approved' && decision !== 'Rejected') return;
  let r = findPendingLeave(leaveId);
  if (!r) {
    let data = null;
    try {
      data = await api('getLeave');
    } catch (err) {
      if (state.token) toast(errorText(err), 'error');
      return;
    }
    if (!state.token) return;
    if (state.tab === 'leave') {
      state.leave = data;
      renderLeave();
    } else if (state.tab === 'home') {
      loadTab('home', { soft: true });
    }
    const all = (data.requests || []).filter(function (x) { return x.id === leaveId; })[0] || null;
    if (all && all.createdByMe) { toast(t('errCannotReviewOwn'), 'error'); return; }
    const pending = (data.pendingForHr || []).filter(function (x) { return x.id === leaveId; })[0] || null;
    if (!pending) {
      toast(t(all ? 'errAlreadyReviewed' : 'errNotFound'), 'error');
      return;
    }
    r = pending;
  }
  if (r.createdByMe) { toast(t('errCannotReviewOwn'), 'error'); return; }
  if (r.status !== 'Submitted') { toast(t('errAlreadyReviewed'), 'error'); return; }
  openLeaveReviewSheet(r, decision);
}

function openLeaveReviewSheet(r, initialDecision) {
  if (!isManager() || !r) return;
  const isBalanceType = BALANCE_LEAVE_TYPES.indexOf(r.leaveType) !== -1;
  const typeLabel = leaveTypeLabel(r.leaveType);
  const days = Number(r.days) || 0;
  const balRaw = leaveApplicantBalances(r) || { annual: 0, medical: 0 };
  const balances = { annual: Number(balRaw.annual) || 0, medical: Number(balRaw.medical) || 0 };
  const current = r.leaveType === 'Annual' ? balances.annual : balances.medical;
  const enough = !isBalanceType || current + 0.000001 >= days;
  let decision = initialDecision === 'Rejected' ? 'Rejected' : 'Approved';
  let payMode = isBalanceType ? (enough ? 'Balance' : 'Unpaid') : '';
  let saving = false;

  const payHtml = isBalanceType
    ? '<div class="field" id="lr-pay-wrap">' +
        '<span class="field-label">' + esc(t('leavePayMode')) + '</span>' +
        '<div class="type-toggle pay-toggle" id="lr-pay">' +
          '<button type="button" class="type-btn pay-btn" data-pay-mode="Balance" id="lr-pay-balance"' + (enough ? '' : ' disabled') + ' aria-pressed="false">' +
            '<strong>' + esc(t('leavePayBalance', { type: typeLabel })) + '</strong>' +
            '<small>' + esc(t('leavePayBalanceHint', { days: fmtNumber(current) })) + '</small></button>' +
          '<button type="button" class="type-btn pay-btn" data-pay-mode="Unpaid" id="lr-pay-unpaid" aria-pressed="false">' +
            '<strong>' + esc(t('leavePayUnpaid')) + '</strong>' +
            '<small>' + esc(t('leavePayUnpaidHint')) + '</small></button>' +
        '</div>' +
      '</div>' +
      (enough ? '' :
        '<div class="notice notice-warn leave-not-enough" id="lr-not-enough">' + icon('alert') +
          '<div><strong>' + esc(t('leaveNotEnoughTitle')) + '</strong><span>' +
          esc(t('leaveNotEnoughText', { balance: fmtNumber(current), type: typeLabel, days: fmtNumber(days) })) +
          '</span></div></div>')
    : '';

  const body = '<div class="segmented segmented-block" id="lr-decision" role="group" aria-label="' + esc(t('leaveDecision')) + '">' +
      '<button type="button" class="seg-btn" data-leave-decision="Approved">' + esc(t('leaveApprove')) + '</button>' +
      '<button type="button" class="seg-btn" data-leave-decision="Rejected">' + esc(t('leaveReject')) + '</button>' +
    '</div>' +
    '<div class="review-summary">' +
      '<div class="review-top">' +
        '<div class="avatar">' + esc(initials(r.staffName || r.staffId)) + '</div>' +
        '<div class="approval-who"><h3>' + esc(r.staffName || r.staffId) + '</h3>' +
          '<p>' + esc(r.staffId) + ' · ' + esc(t('pendingLeaveLabel')) + '</p></div>' +
      '</div>' +
      '<div class="review-grid">' +
        '<div class="review-row"><span>' + esc(t('leaveType')) + '</span><strong>' + esc(typeLabel) + '</strong></div>' +
        '<div class="review-row"><span>' + esc(t('leaveTotalDays')) + '</span><strong>' + esc(fmtNumber(days) + ' ' + t('leaveDays')) + '</strong></div>' +
        '<div class="review-row"><span>' + esc(t('leaveFrom')) + '</span><strong>' + esc(fmtDate(r.dateFrom, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })) + '</strong></div>' +
        '<div class="review-row"><span>' + esc(t('leaveTo')) + '</span><strong>' + esc(fmtDate(r.dateTo, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })) + '</strong></div>' +
      '</div>' +
      '<div class="review-block"><span>' + esc(t('reasonLabel')) + '</span><p>' + esc(r.reason) + '</p></div>' +
      '<div class="review-bal">' + icon('wallet') +
        '<span>' + esc(t('leaveStaffBalances')) + '</span>' +
        '<strong>' + esc(t('leaveStaffBalNow', { annual: fmtNumber(balances.annual), medical: fmtNumber(balances.medical) })) + '</strong>' +
      '</div>' +
    '</div>' +
    '<form id="lr-form" novalidate>' +
      (isBalanceType ? payHtml : '<p class="record-note" id="lr-nonbalance-note">' + icon('info') + '<span>' +
        esc(t('leaveNonBalanceNote', { type: typeLabel })) + '</span></p>') +
      '<label class="field" for="lr-comment"><span class="field-label">' + esc(t('leaveComment')) + '</span>' +
        '<textarea id="lr-comment" class="textarea" maxlength="500" placeholder="' + esc(t('leaveCommentPlaceholder')) + '"></textarea></label>' +
      '<div class="form-error" id="lr-error" role="alert" hidden></div>' +
    '</form>';

  const footer = '<button type="button" class="btn btn-secondary" data-action="sheet-close">' + esc(t('cancel')) + '</button>' +
    '<button type="submit" form="lr-form" id="lr-submit" class="btn btn-primary"></button>';

  const sheet = openSheet({ title: t('leaveRecordTitle'), subtitle: t('leaveRecordSub'), body: body, footer: footer });
  const form = $('#lr-form', sheet.root);
  const decisionWrap = $('#lr-decision', sheet.root);
  const payWrap = $('#lr-pay-wrap', sheet.root);
  const payToggle = $('#lr-pay', sheet.root);
  const balanceBtn = $('#lr-pay-balance', sheet.root);
  const unpaidBtn = $('#lr-pay-unpaid', sheet.root);
  const nonBalanceNote = $('#lr-nonbalance-note', sheet.root);
  const commentInput = $('#lr-comment', sheet.root);
  const errorBox = $('#lr-error', sheet.root);
  const submitBtn = $('#lr-submit', sheet.root);

  function sync() {
    $$('[data-leave-decision]', decisionWrap).forEach(function (btn) {
      const active = btn.getAttribute('data-leave-decision') === decision;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const approving = decision === 'Approved';
    if (payWrap) payWrap.hidden = !approving;
    if (nonBalanceNote) nonBalanceNote.hidden = !approving;
    if (isBalanceType) {
      if (!enough) payMode = 'Unpaid';
      if (payMode !== 'Balance' && payMode !== 'Unpaid') payMode = enough ? 'Balance' : 'Unpaid';
      if (payToggle) {
        $$('[data-pay-mode]', payToggle).forEach(function (btn) {
          const active = btn.getAttribute('data-pay-mode') === payMode;
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
      }
    }
    let label = '';
    let iconName = 'check';
    let btnClass = 'btn-primary';
    if (!approving) {
      label = t('leaveRecordBtnReject');
      iconName = 'x';
      btnClass = 'btn-danger';
    } else if (!isBalanceType) {
      label = t('leaveRecordBtnApprove');
    } else if (payMode === 'Balance') {
      label = t('leaveRecordBtnBalance', { days: fmtNumber(days) });
    } else {
      label = t('leaveRecordBtnUnpaid');
      iconName = 'alert';
    }
    if (!saving) {
      submitBtn.className = 'btn ' + btnClass;
      submitBtn.innerHTML = icon(iconName) + '<span>' + esc(label) + '</span>';
    }
  }

  decisionWrap.addEventListener('click', function (event) {
    const btn = event.target && event.target.closest ? event.target.closest('[data-leave-decision]') : null;
    if (!btn) return;
    const next = btn.getAttribute('data-leave-decision');
    if (next !== 'Approved' && next !== 'Rejected') return;
    decision = next;
    setFormError(errorBox, '');
    sync();
  });

  if (payToggle) {
    payToggle.addEventListener('click', function (event) {
      const btn = event.target && event.target.closest ? event.target.closest('[data-pay-mode]') : null;
      if (!btn || btn.disabled) return;
      const next = btn.getAttribute('data-pay-mode');
      if (next === 'Balance' && !enough) return;
      if (next !== 'Balance' && next !== 'Unpaid') return;
      payMode = next;
      setFormError(errorBox, '');
      sync();
    });
  }
  commentInput.addEventListener('input', function () { setFormError(errorBox, ''); });

  sync();

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (saving) return;
    const comment = commentInput.value.trim();
    if (comment.length > 500) { setFormError(errorBox, t('errComment')); commentInput.focus(); return; }
    const approving = decision === 'Approved';
    const payload = { leaveId: r.id, decision: decision, comment: comment };
    if (approving && isBalanceType) {
      payload.payMode = enough ? payMode : 'Unpaid';
    }
    setFormError(errorBox, '');
    saving = true;
    setSheetLocked(true);
    setButtonBusy(submitBtn, true, t('saving'));
    try {
      await api('reviewLeave', payload);
      if (!state.token) return;
      saving = false;
      closeSheet(true);
      let toastKey = 'toastLeaveApproved';
      if (!approving) toastKey = 'toastLeaveRejected';
      else if (isBalanceType && payload.payMode === 'Balance') toastKey = 'toastLeaveApprovedBalance';
      else if (isBalanceType) toastKey = 'toastLeaveApprovedUnpaid';
      toast(t(toastKey, { days: fmtNumber(days), type: typeLabel }), 'success');
      afterQueueReview('leave');
    } catch (err) {
      if (!state.token) return;
      saving = false;
      setSheetLocked(false);
      setButtonBusy(submitBtn, false);
      if (err.code === 'INSUFFICIENT_BALANCE') {
        if (isBalanceType) payMode = 'Unpaid';
        sync();
        setFormError(errorBox, errorText(err));
      } else if (err.code === 'ALREADY_REVIEWED' || err.code === 'NOT_FOUND' || err.code === 'CANNOT_REVIEW_OWN' || err.code === 'FORBIDDEN' || err.code === 'LOCKED') {
        closeSheet(true);
        toast(errorText(err), 'error');
        afterQueueReview('leave');
      } else {
        sync();
        setFormError(errorBox, errorText(err));
      }
    }
  });
}

/* --------------------------------------------------------------------------
   11. PRINTABLE / PDF FORMS
   Clean paper-style documents rendered inside #print-root. PDFs are produced
   with the browser's own Print → Save as PDF (window.print()); no library.
   -------------------------------------------------------------------------- */
function openPrintDoc(title, paperHtml) {
  const root = document.getElementById('print-root');
  if (!root) return;
  root.innerHTML = '<div class="print-doc" role="document" aria-label="' + esc(title) + '">' +
    '<div class="print-toolbar" role="toolbar" aria-label="' + esc(t('printToolbar')) + '">' +
      '<button type="button" class="btn btn-secondary btn-sm" data-action="print-back">' +
        icon('chevron-left') + '<span>' + esc(t('back')) + '</span></button>' +
      '<span class="print-toolbar-title">' + icon('printer') + '<span>' + esc(t('printToolbar')) + '</span></span>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="print-run">' +
        icon('printer') + '<span>' + esc(t('printBtn')) + '</span></button>' +
    '</div>' +
    '<div class="pd-scroll">' + paperHtml + '</div>' +
  '</div>';
  root.hidden = false;
  document.body.classList.add('print-open');
  window.scrollTo(0, 0);
}

function closePrintView() {
  const root = document.getElementById('print-root');
  if (root) {
    root.innerHTML = '';
    root.hidden = true;
  }
  document.body.classList.remove('print-open');
}

function isPrintOpen() {
  return document.body.classList.contains('print-open');
}

function runPrint() {
  try {
    window.print();
  } catch (e) { /* printing unavailable in this browser */ }
}

function pdVal(value) {
  const s = String(value === null || value === undefined ? '' : value).trim();
  return s ? esc(s) : '&nbsp;';
}

function pdField(label, value, extraClass) {
  const has = String(value === null || value === undefined ? '' : value).trim().length > 0;
  return '<div class="pd-field' + (extraClass ? ' ' + extraClass : '') + '"><span>' + esc(label) + '</span>' +
    '<strong' + (has ? '' : ' class="is-blank"') + '>' + pdVal(value) + '</strong></div>';
}

function pdTick(checked) {
  return '<span class="pd-tick' + (checked ? ' is-checked' : '') + '" aria-hidden="true"></span>';
}

function pdCheck(checked, label) {
  return '<span class="pd-check">' + pdTick(checked) + '<span>' + esc(label) + '</span></span>';
}

function pdHead(title, subtitle) {
  return '<div class="pd-head">' +
    '<div class="pd-company">' + esc(t('printCompany')) + '</div>' +
    '<h1 class="pd-title">' + esc(title) + '</h1>' +
    (subtitle ? '<p class="pd-sub">' + esc(subtitle) + '</p>' : '') +
  '</div>';
}

function pdFoot() {
  return '<p class="pd-generated">' + esc(t('pfGenerated', { date: fmtDateTime(serverNow()) })) + '</p>';
}

/* ------------------------------ OT Claim form ------------------------------ */

function printOtClaim() {
  const ot = state.overtime;
  if (!ot) return;
  const month = resolveMonth(ot.month || state.attendanceMonth);
  const entries = ot.entries || [];
  const claim = ot.claim || null;
  const totals = ot.totals || { normal: 0, rest: 0, public: 0, total: 0 };
  const name = ot.staffName || (state.user && state.user.name) || '';
  const staffId = ot.staffId || (state.user && state.user.staffId) || '';
  const area = claim && claim.area ? claim.area : '';
  const MIN_ROWS = 10;
  const rows = [];

  entries.forEach(function (e) {
    const dt = e.dayType === 'Rest' || e.dayType === 'Public' ? e.dayType : 'Normal';
    rows.push('<tr>' +
      '<td class="pd-c pd-nowrap">' + esc(fmtDate(e.date, { day: '2-digit', month: '2-digit', year: 'numeric' })) + '</td>' +
      '<td class="pd-c">' + esc(fmtDate(e.date, { weekday: 'short' })) + '</td>' +
      '<td class="pd-c">' + esc(e.start || '') + '</td>' +
      '<td class="pd-c">' + esc(e.end || '') + '</td>' +
      '<td class="pd-num">' + esc(fmtNumber(e.hours)) + '</td>' +
      '<td class="pd-c">' + (dt === 'Normal' ? pdTick(true) : '') + '</td>' +
      '<td class="pd-c">' + (dt === 'Rest' ? pdTick(true) : '') + '</td>' +
      '<td class="pd-c">' + (dt === 'Public' ? pdTick(true) : '') + '</td>' +
      '<td class="pd-remarks">' + esc(e.remarks || '') + '</td>' +
    '</tr>');
  });
  while (rows.length < MIN_ROWS) rows.push('<tr class="pd-blankrow"><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>');

  const table = '<table class="pd-table pd-ot-table">' +
    '<colgroup><col style="width:11%"><col style="width:8%"><col style="width:7%"><col style="width:7%"><col style="width:7%"><col style="width:10%"><col style="width:9%"><col style="width:9%"><col style="width:32%"></colgroup>' +
    '<thead><tr>' +
      '<th>' + esc(t('pfDate')) + '</th>' +
      '<th>' + esc(t('pfDay')) + '</th>' +
      '<th>' + esc(t('pfStart')) + '</th>' +
      '<th>' + esc(t('pfEnd')) + '</th>' +
      '<th>' + esc(t('pfHours')) + '</th>' +
      '<th>' + esc(t('pfNormalDay')) + '</th>' +
      '<th>' + esc(t('pfRestDay')) + '</th>' +
      '<th>' + esc(t('pfPublicDay')) + '</th>' +
      '<th>' + esc(t('pfRemarks')) + '</th>' +
    '</tr></thead>' +
    '<tbody>' + rows.join('') + '</tbody>' +
    '<tfoot><tr class="pd-total-row">' +
      '<td colspan="4" class="pd-right">' + esc(t('pfTotal')) + '</td>' +
      '<td class="pd-num">' + esc(fmtNumber(totals.total)) + '</td>' +
      '<td class="pd-num">' + esc(fmtNumber(totals.normal)) + '</td>' +
      '<td class="pd-num">' + esc(fmtNumber(totals.rest)) + '</td>' +
      '<td class="pd-num">' + esc(fmtNumber(totals.public)) + '</td>' +
      '<td></td>' +
    '</tr></tfoot>' +
  '</table>';

  const breakdown = '<div class="pd-breakdown">' +
    '<span>' + esc(t('pfTotalNormal')) + ': <strong>' + esc(fmtHours(totals.normal)) + '</strong></span>' +
    '<span>' + esc(t('pfTotalRest')) + ': <strong>' + esc(fmtHours(totals.rest)) + '</strong></span>' +
    '<span>' + esc(t('pfTotalPublic')) + ': <strong>' + esc(fmtHours(totals.public)) + '</strong></span>' +
    '<span class="pd-breakdown-total">' + esc(t('pfGrandTotal')) + ': <strong>' + esc(fmtHours(totals.total)) + '</strong></span>' +
  '</div>';

  const paper = '<div class="pd-sheet pd-ot">' +
    pdHead(t('printOtTitle'), fmtMonth(month)) +
    '<div class="pd-grid-2">' +
      pdField(t('pfName'), name) +
      pdField(t('pfStaffId'), staffId) +
    '</div>' +
    '<div class="pd-grid-2">' +
      pdField(t('pfArea'), area) +
      pdField(t('pfMonth'), fmtMonth(month)) +
    '</div>' +
    table +
    breakdown +
    '<div class="notice pd-note">' + pdTick(true) + '<span>' + esc(t('pfOtNote')) + '</span></div>' +
    '<table class="pd-sign"><tr>' +
      '<td><div class="pd-sign-line"></div><strong>' + esc(t('pfApplicantSign')) + '</strong><span>' + esc(name) + '</span></td>' +
      '<td><div class="pd-sign-line"></div><strong>' + esc(t('pfVerifiedBy')) + '</strong><span>&nbsp;</span></td>' +
      '<td class="pd-sign-date"><div class="pd-sign-line"></div><strong>' + esc(t('pfDateLabel')) + '</strong><span>&nbsp;</span></td>' +
    '</tr></table>' +
    pdFoot() +
  '</div>';

  openPrintDoc(t('printOtTitle'), paper);
}

/* ------------------------------ Leave request form ------------------------------ */

function printLeaveForm(request, balances) {
  const r = request || null;
  const isHrUser = isManager();
  const prefill = !r && !isHrUser;
  const name = r ? (r.staffName || r.staffId) : (prefill ? ((state.user && state.user.name) || '') : '');
  const staffId = r ? r.staffId : (prefill ? ((state.user && state.user.staffId) || '') : '');
  let bal = balances || null;
  if (!bal && r) bal = leaveApplicantBalances(r);
  if (!bal && prefill && state.leave) bal = state.leave.balances;
  const balAnnual = bal ? fmtNumber(bal.annual) : '';
  const balMedical = bal ? fmtNumber(bal.medical) : '';
  const type = r ? r.leaveType : '';
  const status = r ? r.status : '';
  const approved = status === 'Approved';
  const rejected = status === 'Rejected';
  const cancelled = status === 'Cancelled';
  const submitted = status === 'Submitted';
  const balanceDeducted = r && Number(r.balanceDeducted) > 0;
  const unpaid = approved && !!r.unpaid;
  const noBalance = approved && !unpaid && !balanceDeducted;

  const typeChecks = '<div class="pd-checks pd-checks-wrap">' +
    LEAVE_TYPES.map(function (v) { return pdCheck(type === v, leaveTypeLabel(v)); }).join('') +
  '</div>';

  const deductText = balanceDeducted
    ? t('leaveDetailBalance', { type: leaveTypeLabel(r.balanceType || r.leaveType), days: fmtNumber(r.balanceDeducted) })
    : '';

  let statusNote = '';
  if (submitted) statusNote = '<p class="pd-status-note">' + esc(t('pfNotRecorded')) + '</p>';
  else if (cancelled) statusNote = '<p class="pd-status-note">' + esc(t('pfCancelled')) + '</p>';

  const paper = '<div class="pd-sheet pd-leave">' +
    pdHead(t('printLeaveTitle'), '') +
    '<div class="pd-grid-2">' +
      pdField(t('pfName'), name) +
      pdField(t('pfStaffId'), staffId) +
    '</div>' +
    '<div class="pd-box pd-type-box">' +
      '<span class="pd-box-label">' + esc(t('pfLeaveTypeLabel')) + '</span>' +
      typeChecks +
    '</div>' +
    '<div class="pd-grid-3">' +
      pdField(t('pfFrom'), r ? fmtDate(r.dateFrom) : '') +
      pdField(t('pfTo'), r ? fmtDate(r.dateTo) : '') +
      pdField(t('pfTotalDays'), r ? fmtNumber(r.days) + ' ' + t('leaveDays') : '') +
    '</div>' +
    '<div class="pd-box"><span class="pd-box-label">' + esc(t('pfReason')) + '</span>' +
      '<p class="pd-reason">' + (r && r.reason ? esc(r.reason) : '&nbsp;') + '</p></div>' +
    '<div class="pd-subhead">' + esc(t('pfBalances')) + '</div>' +
    '<div class="pd-grid-2">' +
      pdField(t('pfAnnualShort'), balAnnual) +
      pdField(t('pfMedicalShort'), balMedical) +
    '</div>' +
    '<div class="pd-hrbox">' +
      '<div class="pd-hrbox-head">' + esc(t('pfHrUse')) + '<span>' + esc(t('pfRecordedBy')) + ' (HR)</span></div>' +
      '<div class="pd-hr-row">' +
        '<div class="pd-hr-cell"><span class="pd-mini-label">' + esc(t('leaveDecision')) + '</span>' +
          '<div class="pd-checks">' + pdCheck(approved, t('pfApproved')) + pdCheck(rejected, t('pfRejected')) + '</div></div>' +
        '<div class="pd-hr-cell"><span class="pd-mini-label">' + esc(t('pfBalanceDeduct')) + '</span>' +
          '<strong class="pd-hr-value' + (deductText ? '' : ' is-blank') + '">' + pdVal(deductText) + '</strong></div>' +
      '</div>' +
      '<div class="pd-hr-row">' +
        '<div class="pd-checks pd-checks-wrap">' + pdCheck(unpaid, t('pfUnpaid')) + pdCheck(noBalance, t('pfNoBalance')) + '</div>' +
      '</div>' +
      '<div class="pd-hr-row">' +
        '<div class="pd-hr-cell">' + pdField(t('pfRecordedBy'), r ? (r.reviewedByName || r.reviewedBy || '') : '') + '</div>' +
        '<div class="pd-hr-cell">' + pdField(t('pfDateLabel'), r && r.reviewedAt ? fmtDate(r.reviewedAt) : '') + '</div>' +
      '</div>' +
      '<div class="pd-hr-comment"><span class="pd-mini-label">' + esc(t('pfHrComment')) + '</span>' +
        '<p>' + (r && r.reviewComment ? esc(r.reviewComment) : '&nbsp;') + '</p></div>' +
      statusNote +
    '</div>' +
    '<p class="pd-note pd-note-line">' + esc(t('pfLeaveNote')) + '</p>' +
    '<table class="pd-sign"><tr>' +
      '<td><div class="pd-sign-line"></div><strong>' + esc(t('pfApplicantSign')) + '</strong><span>' + esc(name) + '</span></td>' +
      '<td class="pd-sign-date"><div class="pd-sign-line"></div><strong>' + esc(t('pfDateLabel')) + '</strong><span>&nbsp;</span></td>' +
    '</tr></table>' +
    pdFoot() +
  '</div>';

  openPrintDoc(t('printLeaveTitle'), paper);
}

/* ------------------------------ Claims monthly handout ------------------------------ */

function pdPettyLedgerHtml(ledger) {
  const entries = ledger.entries || [];
  const rows = entries.map(function (e) {
    return '<tr>' +
      '<td class="pd-c pd-nowrap">' + esc(fmtDate(e.date, { day: '2-digit', month: '2-digit', year: '2-digit' })) + '</td>' +
      '<td>' + esc(e.description) + '</td>' +
      '<td class="pd-nowrap">' + esc(e.staffName || e.staffId || '') + '</td>' +
      '<td class="pd-num">' + (Number(e.cashIn) > 0 ? esc(fmtMoney(e.cashIn)) : '—') + '</td>' +
      '<td class="pd-num">' + (Number(e.cashOut) > 0 ? esc(fmtMoney(e.cashOut)) : '—') + '</td>' +
      '<td class="pd-num"><strong>' + esc(fmtMoney(e.balance)) + '</strong></td>' +
      '<td class="pd-c">' + esc(e.receiptId ? t('pfYes') : t('pfNo')) + '</td>' +
    '</tr>';
  }).join('');

  const table = '<table class="pd-table pd-petty-table">' +
    '<colgroup><col style="width:10%"><col style="width:27%"><col style="width:15%"><col style="width:11%"><col style="width:11%"><col style="width:13%"><col style="width:13%"></colgroup>' +
    '<thead><tr>' +
      '<th>' + esc(t('pfDate')) + '</th>' +
      '<th>' + esc(t('pfDescription')) + '</th>' +
      '<th>' + esc(t('pfBy')) + '</th>' +
      '<th>' + esc(t('pfCashIn')) + '</th>' +
      '<th>' + esc(t('pfExpenses')) + '</th>' +
      '<th>' + esc(t('pfBalance')) + '</th>' +
      '<th>' + esc(t('pfReceipt')) + '</th>' +
    '</tr></thead>' +
    '<tbody>' + (rows || '<tr><td colspan="7" class="pd-empty-cell">' + esc(t('pettyNoEntries')) + '</td></tr>') + '</tbody>' +
    '<tfoot><tr class="pd-total-row">' +
      '<td colspan="3" class="pd-right">' + esc(t('pfTotal')) + '</td>' +
      '<td class="pd-num">' + esc(fmtMoney(ledger.totalIn)) + '</td>' +
      '<td class="pd-num">' + esc(fmtMoney(ledger.totalOut)) + '</td>' +
      '<td class="pd-num">' + esc(fmtMoney(ledger.balance)) + '</td>' +
      '<td></td>' +
    '</tr></tfoot>' +
  '</table>';

  return '<section class="pd-section pd-ledger">' +
    '<div class="pd-ledger-head">' +
      '<div class="pd-ledger-title"><strong>' + esc(ledger.area) + '</strong>' +
        '<span>' + esc(t('pettyBy', { name: ledger.createdByName || ledger.createdBy || '' })) + ' · ' +
          esc(t('pettyEntryCount', { count: entries.length })) + '</span></div>' +
      '<span class="pd-pill">' + esc(statusText(ledger.status)) + '</span>' +
    '</div>' +
    table +
  '</section>';
}

function printClaimsHandout() {
  const data = state.claims;
  if (!data) return;
  const month = resolveMonth(data.month || state.claimsMonth);
  const ledgers = data.ledgers || [];
  const claims = data.claims || [];

  const totalIn = ledgers.reduce(function (s, l) { return s + (Number(l.totalIn) || 0); }, 0);
  const totalOut = ledgers.reduce(function (s, l) { return s + (Number(l.totalOut) || 0); }, 0);
  const closing = ledgers.reduce(function (s, l) { return s + (Number(l.balance) || 0); }, 0);
  const claimsTotal = claims.reduce(function (s, c) { return s + (Number(c.amount) || 0); }, 0);
  let receiptCount = 0;
  ledgers.forEach(function (l) {
    (l.entries || []).forEach(function (e) { if (e.receiptId) receiptCount++; });
  });
  claims.forEach(function (c) { if (c.receiptId) receiptCount++; });

  const pettyHtml = ledgers.length
    ? ledgers.map(pdPettyLedgerHtml).join('')
    : '<p class="pd-empty">' + esc(t('pfNoPetty')) + '</p>';

  const claimRows = claims.map(function (c) {
    return '<tr>' +
      '<td class="pd-nowrap">' + esc(c.staffName || c.staffId) + '<br><small>' + esc(c.staffId) + '</small></td>' +
      '<td class="pd-c pd-nowrap">' + esc(fmtDate(c.date, { day: '2-digit', month: '2-digit', year: '2-digit' })) + '</td>' +
      '<td class="pd-nowrap">' + esc(claimCategoryLabel(c.category)) + '</td>' +
      '<td>' + esc(c.description) + '</td>' +
      '<td class="pd-num">' + esc(fmtMoney(c.amount)) + '</td>' +
      '<td class="pd-nowrap">' + esc(statusText(c.status)) + '</td>' +
      '<td class="pd-c">' + esc(c.receiptId ? t('pfYes') : t('pfNo')) + '</td>' +
    '</tr>';
  }).join('');

  let claimsHtml = '';
  if (claims.length) {
    claimsHtml = '<table class="pd-table pd-claims-table">' +
      '<colgroup><col style="width:15%"><col style="width:10%"><col style="width:12%"><col style="width:27%"><col style="width:11%"><col style="width:14%"><col style="width:11%"></colgroup>' +
      '<thead><tr>' +
        '<th>' + esc(t('claimStaffLabel')) + '</th>' +
        '<th>' + esc(t('pfDate')) + '</th>' +
        '<th>' + esc(t('pfCategory')) + '</th>' +
        '<th>' + esc(t('pfDescription')) + '</th>' +
        '<th>' + esc(t('pfAmount')) + '</th>' +
        '<th>' + esc(t('pfStatus')) + '</th>' +
        '<th>' + esc(t('pfReceipt')) + '</th>' +
      '</tr></thead>' +
      '<tbody>' + claimRows + '</tbody>' +
      '<tfoot><tr class="pd-total-row">' +
        '<td colspan="4" class="pd-right">' + esc(t('pfClaimsTotal')) + '</td>' +
        '<td class="pd-num">' + esc(fmtMoney(claimsTotal)) + '</td>' +
        '<td colspan="2"></td>' +
      '</tr></tfoot>' +
    '</table>';
  } else {
    claimsHtml = '<p class="pd-empty">' + esc(t('pfNoClaims')) + '</p>';
  }

  const summary = '<div class="pd-summary-box">' +
    '<div class="pd-summary-grid">' +
      '<div><span>' + esc(t('pfTotalCashIn')) + '</span><strong>' + esc(fmtMoney(totalIn)) + '</strong></div>' +
      '<div><span>' + esc(t('pfTotalExpenses')) + '</span><strong>' + esc(fmtMoney(totalOut)) + '</strong></div>' +
      '<div><span>' + esc(t('pfClosing')) + '</span><strong>' + esc(fmtMoney(closing)) + '</strong></div>' +
      '<div><span>' + esc(t('pfClaimsTotal')) + '</span><strong>' + esc(fmtMoney(claimsTotal)) + '</strong></div>' +
    '</div>' +
    '<p class="pd-summary-line">' + esc(t('pfClaimSummaryLine', {
      claims: claims.length, receipts: receiptCount, amount: fmtMoney(claimsTotal)
    })) + '</p>' +
  '</div>';

  const paper = '<div class="pd-sheet pd-handout">' +
    pdHead(t('printClaimsTitle'), fmtMonth(month)) +
    '<section class="pd-section">' +
      '<h2 class="pd-section-title">' + esc(t('pfPettySection')) + '</h2>' +
      pettyHtml +
    '</section>' +
    '<section class="pd-section">' +
      '<h2 class="pd-section-title">' + esc(t('pfPersonalSection')) + '</h2>' +
      claimsHtml +
    '</section>' +
    summary +
    '<table class="pd-sign"><tr>' +
      '<td><div class="pd-sign-line"></div><strong>' + esc(t('pfPreparedBy')) + '</strong><span>&nbsp;</span></td>' +
      '<td><div class="pd-sign-line"></div><strong>' + esc(t('pfReceivedBy')) + '</strong><span>&nbsp;</span></td>' +
      '<td class="pd-sign-date"><div class="pd-sign-line"></div><strong>' + esc(t('pfDateLabel')) + '</strong><span>&nbsp;</span></td>' +
    '</tr></table>' +
    pdFoot() +
  '</div>';

  openPrintDoc(t('printClaimsTitle'), paper);
}

/* ------------------------------ My claims (staff) ------------------------------ */

function printMyClaims() {
  const data = state.claims;
  if (!data) return;
  const month = resolveMonth(data.month || state.claimsMonth);
  const own = (data.claims || []).filter(isOwnClaim);
  const total = own.reduce(function (s, c) { return s + (Number(c.amount) || 0); }, 0);
  const name = (state.user && state.user.name) || '';
  const staffId = (state.user && state.user.staffId) || '';

  let content = '';
  if (own.length) {
    const rows = own.map(function (c) {
      return '<tr>' +
        '<td class="pd-c pd-nowrap">' + esc(fmtDate(c.date, { day: '2-digit', month: '2-digit', year: '2-digit' })) + '</td>' +
        '<td class="pd-nowrap">' + esc(claimCategoryLabel(c.category)) + '</td>' +
        '<td>' + esc(c.description) + '</td>' +
        '<td class="pd-num">' + esc(fmtMoney(c.amount)) + '</td>' +
        '<td class="pd-nowrap">' + esc(statusText(c.status)) + '</td>' +
        '<td class="pd-c">' + esc(c.receiptId ? t('pfYes') : t('pfNo')) + '</td>' +
      '</tr>';
    }).join('');
    content = '<table class="pd-table pd-myclaims-table">' +
      '<colgroup><col style="width:11%"><col style="width:13%"><col style="width:33%"><col style="width:13%"><col style="width:17%"><col style="width:13%"></colgroup>' +
      '<thead><tr>' +
        '<th>' + esc(t('pfDate')) + '</th>' +
        '<th>' + esc(t('pfCategory')) + '</th>' +
        '<th>' + esc(t('pfDescription')) + '</th>' +
        '<th>' + esc(t('pfAmount')) + '</th>' +
        '<th>' + esc(t('pfStatus')) + '</th>' +
        '<th>' + esc(t('pfReceipt')) + '</th>' +
      '</tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
      '<tfoot><tr class="pd-total-row">' +
        '<td colspan="3" class="pd-right">' + esc(t('pfClaimsTotal')) + '</td>' +
        '<td class="pd-num">' + esc(fmtMoney(total)) + '</td>' +
        '<td colspan="2"></td>' +
      '</tr></tfoot>' +
    '</table>';
  } else {
    content = '<p class="pd-empty">' + esc(t('claimNoClaimsTitle', { month: fmtMonth(month) })) + '</p>';
  }

  const paper = '<div class="pd-sheet pd-myclaims">' +
    pdHead(t('printMyClaimsTitle'), fmtMonth(month)) +
    '<div class="pd-grid-2">' +
      pdField(t('pfName'), name) +
      pdField(t('pfStaffId'), staffId) +
    '</div>' +
    content +
    '<table class="pd-sign"><tr>' +
      '<td><div class="pd-sign-line"></div><strong>' + esc(t('pfApplicantSign')) + '</strong><span>' + esc(name) + '</span></td>' +
      '<td class="pd-sign-date"><div class="pd-sign-line"></div><strong>' + esc(t('pfDateLabel')) + '</strong><span>&nbsp;</span></td>' +
    '</tr></table>' +
    pdFoot() +
  '</div>';

  openPrintDoc(t('printMyClaimsTitle'), paper);
}

/* --------------------------------------------------------------------------
   12. LIVE CLOCK + ELAPSED TIMERS
   -------------------------------------------------------------------------- */
function tickClock() {
  if (!state.token) return;
  const clockEl = $('#server-clock');
  const dateEl = $('#server-date');
  if (clockEl) clockEl.textContent = fmtClock(serverNow());
  if (dateEl) dateEl.textContent = fmtDateLong(serverNow());
  $$('[data-punch-clock]').forEach(function (el) {
    el.textContent = fmtClock(serverNow());
  });
  $$('[data-live-elapsed]').forEach(function (el) {
    el.textContent = fmtDuration(elapsedMinutes(el.getAttribute('data-live-elapsed')));
  });
}

function startClockTicker() {
  stopClockTicker();
  state.clockTimer = window.setInterval(tickClock, 1000);
}

function stopClockTicker() {
  if (state.clockTimer) {
    window.clearInterval(state.clockTimer);
    state.clockTimer = null;
  }
}

/* --------------------------------------------------------------------------
   13. SHEETS, TOASTS, FORM HELPERS
   -------------------------------------------------------------------------- */
function toast(message, type) {
  const root = $('#toast-root');
  if (!root) return;
  const kind = type || 'info';
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  const iconName = kind === 'success' ? 'check-circle' : kind === 'error' ? 'alert' : 'info';
  el.innerHTML = icon(iconName) + '<span>' + esc(message) + '</span>';
  root.appendChild(el);
  while (root.children.length > 3) root.removeChild(root.firstElementChild);
  window.setTimeout(function () {
    el.classList.add('leaving');
    window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 240);
  }, kind === 'error' ? 6000 : 4000);
}

function setFormError(el, message) {
  if (!el) return;
  if (!message) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  el.hidden = false;
  el.innerHTML = icon('alert') + '<span>' + esc(message) + '</span>';
  // Long sheets (staff form) can push the error below the fold; bring it into view.
  if (typeof el.scrollIntoView === 'function') {
    try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* older browsers */ }
  }
}

function setSheetLocked(locked) {
  state.sheetLocked = !!locked;
  $$('[data-action="sheet-close"]').forEach(function (btn) {
    btn.disabled = !!locked;
    btn.style.opacity = locked ? '0.4' : '';
  });
}

function openSheet(opts) {
  closeSheet(true);
  const root = document.createElement('div');
  root.className = 'sheet-backdrop';
  const isDialog = !!opts.dialog;
  if (isDialog) {
    root.classList.add('is-center');
    root.innerHTML = opts.html || '';
  } else {
    root.innerHTML = '<section class="sheet' + (opts.className ? ' ' + opts.className : '') +
      '" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabindex="-1">' +
      '<div class="sheet-grab"></div>' +
      '<header class="sheet-head"><div class="sheet-title-wrap">' +
        '<h2 class="sheet-title" id="sheet-title">' + esc(opts.title || '') + '</h2>' +
        (opts.subtitle ? '<p class="sheet-subtitle" id="sheet-subtitle">' + esc(opts.subtitle) + '</p>' : '') +
      '</div><button type="button" class="sheet-close" data-action="sheet-close" aria-label="' + esc(t('close')) + '">' +
      icon('x') + '</button></header>' +
      '<div class="sheet-body">' + (opts.body || '') + '</div>' +
      (opts.footer ? '<footer class="sheet-footer">' + opts.footer + '</footer>' : '') +
      '</section>';
  }
  $('#sheet-root').appendChild(root);
  document.body.classList.add('sheet-open');
  state.sheetLocked = false;
  state.sheetOpen = true;
  void root.offsetWidth;
  root.classList.add('open');

  root.addEventListener('click', function (event) {
    if (event.target === root) requestCloseSheet();
  });

  const focusWrap = root.querySelector('.sheet, .confirm-card');
  const explicit = root.querySelector('[data-autofocus]') || focusWrap;
  if (explicit) {
    try { explicit.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  return {
    root: root,
    sheet: root.querySelector('.sheet') || root.querySelector('.confirm-card'),
    body: root.querySelector('.sheet-body') || root,
    footer: root.querySelector('.sheet-footer')
  };
}

function requestCloseSheet() {
  if (state.sheetLocked) return;
  closeSheet(false);
}

function closeSheet(immediate) {
  const backdrop = $('#sheet-root') ? $('#sheet-root').querySelector('.sheet-backdrop') : null;
  state.sheetLocked = false;
  state.sheetOpen = false;
  document.body.classList.remove('sheet-open');
  if (!backdrop) return;
  if (immediate) {
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    return;
  }
  backdrop.classList.remove('open');
  window.setTimeout(function () {
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
  }, 210);
}

function isValidDateInput(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const d = new Date(value + 'T12:00:00+08:00');
  if (isNaN(d.getTime())) return false;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(d);
  const pick = function (type) {
    for (let i = 0; i < parts.length; i++) if (parts[i].type === type) return parts[i].value;
    return '';
  };
  return pick('year') + '-' + pick('month') + '-' + pick('day') === value;
}

/* --------------------------------------------------------------------------
   14. CLOCK IN / CLOCK OUT SHEET (server time + GPS)
   -------------------------------------------------------------------------- */
function openPunchSheet(mode) {
  const att = state.attendance;
  if (!att) return;
  const status = att.today ? att.today.status : 'none';
  const isIn = mode === 'in';
  if (isIn && status === 'open') {
    toast(t('errAlreadyClockedIn'), 'error');
    loadTab('attendance', { soft: true });
    return;
  }
  if (!isIn && status !== 'open') {
    toast(t('errNotClockedIn'), 'error');
    loadTab('attendance', { soft: true });
    return;
  }

  const currentJob = !isIn && att.today.record ? att.today.record.clockInJob : '';
  const confirmText = isIn ? t('confirmClockIn') : t('confirmClockOut');

  const jobTickHtml = JOB_SITE_OPTIONS.map(function (opt) {
    return '<button type="button" class="job-tick" data-job-option="' + esc(opt) + '" aria-pressed="false">' +
      '<span class="job-tick-box" aria-hidden="true">' + icon('check') + '</span>' +
      '<strong>' + esc(opt) + '</strong></button>';
  }).join('');

  const body = '<div class="punch-time-chip"><span>' + esc(t('serverTimeNow')) + '</span>' +
      '<strong data-punch-clock>' + esc(fmtClock(serverNow())) + '</strong></div>' +
    '<form id="punch-form" novalidate>' +
      '<div class="field">' +
        '<span class="field-label" id="punch-job-label">' + esc(t('jobSite')) + '</span>' +
        '<div class="job-ticks" id="punch-job-options" role="group" aria-labelledby="punch-job-label">' + jobTickHtml + '</div>' +
        '<span class="input-wrap">' + icon('briefcase', 'input-icon') +
        '<input id="punch-job" class="input has-icon" type="text" maxlength="120" autocomplete="off" list="job-suggestions" ' +
        'aria-labelledby="punch-job-label" placeholder="' + esc(t('jobPlaceholder')) + '" value="' + esc(currentJob) + '"></span>' +
        '<p class="field-hint">' + esc(t('jobTickHint')) + '</p>' +
      '</div>' +
      jobDatalistHtml(att.jobSuggestions) +
      '<div class="gps-panel loading" id="gps-panel" role="status" aria-live="polite"></div>' +
      '<label class="gps-toggle"><input id="punch-use-gps" type="checkbox" checked><span><strong>' + esc(t('gpsInclude')) + '</strong><small>' + esc(t('gpsIncludeHint')) + '</small></span></label>' +
      '<p class="gps-note">' + esc(t('gpsNote')) + '</p>' +
      '<div class="form-error" id="punch-error" role="alert" hidden></div>' +
    '</form>';

  const footer = '<button type="button" class="btn btn-secondary" data-action="sheet-close">' + esc(t('cancel')) + '</button>' +
    '<button type="submit" form="punch-form" id="punch-confirm" class="btn btn-primary" disabled>' +
    icon(isIn ? 'log-in' : 'log-out') + '<span>' + esc(confirmText) + '</span></button>';

  const sheet = openSheet({
    title: isIn ? t('clockIn') : t('clockOut'),
    subtitle: isIn ? t('punchSheetInSub') : t('punchSheetOutSub'),
    body: body,
    footer: footer
  });

  const jobInput = $('#punch-job', sheet.root);
  const gpsPanel = $('#gps-panel', sheet.root);
  const errorBox = $('#punch-error', sheet.root);
  const confirmBtn = $('#punch-confirm', sheet.root);
  const form = $('#punch-form', sheet.root);
  const jobTicks = $$('[data-job-option]', sheet.root);
  const useGps = $('#punch-use-gps', sheet.root);

  let geo = null;
  let geoError = '';
  let geoSeq = 0;
  let saving = false;

  function refreshConfirm() {
    const jobOk = jobInput.value.trim().length >= 2;
    // Location is optional (preferred): only the job/site is required before saving.
    confirmBtn.disabled = saving || !jobOk;
  }

  function syncJobTicks() {
    const value = jobInput.value.trim().toLowerCase();
    jobTicks.forEach(function (btn) {
      const active = btn.getAttribute('data-job-option').toLowerCase() === value;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function paintGps(kind) {
    gpsPanel.className = 'gps-panel ' + kind;
    if (kind === 'off') { gpsPanel.innerHTML = icon('map-pin') + '<div class="gps-text"><span class="gps-title">' + esc(t('gpsInclude')) + '</span><span class="gps-sub">' + esc(t('gpsIncludeHint')) + '</span></div>'; } else if (kind === 'loading') {
      gpsPanel.innerHTML = '<span class="spinner"></span><div class="gps-text">' +
        '<span class="gps-title">' + esc(t('gpsLoadingTitle')) + '</span>' +
        '<span class="gps-sub">' + esc(t('gpsLoadingSub')) + '</span></div>';
    } else if (kind === 'ready' && geo) {
      gpsPanel.innerHTML = icon('map-pin') + '<div class="gps-text">' +
        '<span class="gps-title">' + esc(t('gpsReadyTitle')) + '</span>' +
        '<span class="gps-sub">' + esc(t('gpsReadySub', {
          lat: geo.lat.toFixed(6), lng: geo.lng.toFixed(6), acc: Math.round(geo.accuracy)
        })) + '</span></div>';
    } else {
      gpsPanel.innerHTML = icon('alert') + '<div class="gps-text">' +
        '<span class="gps-title">' + esc(t('gpsErrorTitle')) + '</span>' +
        '<span class="gps-sub">' + esc(geoError || t('errLocationUnavailable')) + '</span></div>' +
        '<button type="button" class="gps-retry">' + esc(t('gpsRetry')) + '</button>';
      const retry = gpsPanel.querySelector('.gps-retry');
      if (retry) retry.addEventListener('click', loadLocation);
    }
  }

  function loadLocation() {
    geoSeq++;
    const mySeq = geoSeq;
    geo = null;
    geoError = '';
    paintGps('loading');
    refreshConfirm();

    if (!navigator.geolocation) {
      geoError = t('errLocationUnsupported');
      paintGps('error');
      refreshConfirm();
      return;
    }

    navigator.geolocation.getCurrentPosition(function (position) {
      if (mySeq !== geoSeq || !document.body.contains(sheet.root)) return;
      geo = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: isFinite(position.coords.accuracy) ? position.coords.accuracy : 0
      };
      geoError = '';
      paintGps('ready');
      refreshConfirm();
    }, function (geoErr) {
      if (mySeq !== geoSeq || !document.body.contains(sheet.root)) return;
      geo = null;
      if (geoErr && geoErr.code === 1) geoError = t('errLocationDenied');
      else if (geoErr && geoErr.code === 3) geoError = t('errLocationTimeout');
      else geoError = t('errLocationUnavailable');
      paintGps('error');
      refreshConfirm();
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }

  jobInput.addEventListener('input', function () {
    setFormError(errorBox, '');
    syncJobTicks();
    refreshConfirm();
  });

  useGps.addEventListener('change', function () {
    if (useGps.checked) {
      loadLocation();
    } else {
      geo = null;
      geoError = '';
      paintGps('off');
      refreshConfirm();
    }
  });

  jobTicks.forEach(function (btn) {
    btn.addEventListener('click', function () {
      jobInput.value = btn.getAttribute('data-job-option') || '';
      setFormError(errorBox, '');
      syncJobTicks();
      refreshConfirm();
    });
  });

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (saving) return;
    if (!useGps.checked) {
      // Keep the optional-location state explicit and remove any stale error panel.
      geo = null;
      geoError = '';
      paintGps('off');
    }
    let job = jobInput.value.trim();
    if (job.length < 2) {
      setFormError(errorBox, t('errJobRequired'));
      jobInput.focus();
      return;
    }
    // Use the exact tick label when the typed value matches a tick option.
    for (let i = 0; i < JOB_SITE_OPTIONS.length; i++) {
      if (JOB_SITE_OPTIONS[i].toLowerCase() === job.toLowerCase()) { job = JOB_SITE_OPTIONS[i]; break; }
    }

    setFormError(errorBox, '');
    saving = true;
    setSheetLocked(true);
    setButtonBusy(confirmBtn, true, t('saving'));
    confirmBtn.disabled = true;

    try {
      const payload = { jobSite: job, lat: '', lng: '', accuracy: '' };
      if (useGps.checked && geo) { payload.lat = geo.lat; payload.lng = geo.lng; payload.accuracy = geo.accuracy; }
      const result = await api(isIn ? 'clockIn' : 'clockOut', payload);
      if (!state.token) return;
      saving = false;
      setSheetLocked(false);
      closeSheet(true);
      const savedAt = isIn ? result.record.clockInAt : result.record.clockOutAt;
      toast(t(isIn ? 'toastClockedIn' : 'toastClockedOut', { time: fmtTime(savedAt) }), 'success');
      invalidateHome();
      loadTab('attendance', { soft: true });
    } catch (err) {
      if (!state.token) return;
      saving = false;
      setSheetLocked(false);
      setButtonBusy(confirmBtn, false);
      refreshConfirm();
      setFormError(errorBox, errorText(err));
      if (err.code === 'ALREADY_CLOCKED_IN' || err.code === 'NOT_CLOCKED_IN') {
        closeSheet(true);
        toast(errorText(err), 'error');
        loadTab('attendance', { soft: true });
      }
    }
  });

  syncJobTicks();
  paintGps('loading');
  refreshConfirm();
  loadLocation();
}

/* --------------------------------------------------------------------------
   15. SETTINGS + LOGOUT CONFIRM
   -------------------------------------------------------------------------- */
function openSettingsSheet() {
  const user = state.user;
  if (!user) return;
  const adminHtml = isAdmin()
    ? '<div class="settings-group"><p class="settings-label">' + esc(t('adminLabel')) + '</p>' +
      '<button type="button" class="setting-link" data-action="open-staff-admin">' +
        '<span class="setting-link-icon">' + icon('users') + '</span>' +
        '<span class="setting-link-main"><span class="setting-link-title">' + esc(t('staffManagement')) + '</span>' +
        '<span class="setting-link-sub">' + esc(t('staffManagementSub')) + '</span></span>' +
        icon('chevron-right') +
      '</button></div>'
    : '';

  const body = '<div class="profile-card">' +
      '<div class="avatar avatar-lg">' + esc(initials(user.name)) + '</div>' +
      '<div class="profile-info"><h3 class="profile-name">' + esc(user.name) + '</h3>' +
        '<p class="profile-meta">' + esc(user.staffId) + ' · ' + esc(roleLabel(user.role)) + '</p></div>' +
    '</div>' +
    '<div class="settings-group"><p class="settings-label">' + esc(t('language')) + '</p>' +
      '<div class="setting-block"><p class="setting-block-title">' + esc(t('language')) + '</p>' +
        '<p class="setting-block-sub">' + esc(t('languageSub')) + '</p>' +
        '<div class="segmented segmented-block" role="group" aria-label="' + esc(t('language')) + '">' +
          '<button type="button" class="seg-btn' + (state.lang === 'en' ? ' is-active' : '') + '" data-set-lang="en">' + esc(t('langEnglish')) + '</button>' +
          '<button type="button" class="seg-btn' + (state.lang === 'ms' ? ' is-active' : '') + '" data-set-lang="ms">' + esc(t('langMalay')) + '</button>' +
        '</div></div></div>' +
    adminHtml +
    '<button type="button" class="btn btn-danger-soft btn-block" data-action="ask-logout">' +
      icon('log-out') + '<span>' + esc(t('logout')) + '</span></button>' +
    '<p class="settings-version">' + esc(t('versionLabel')) + '</p>';

  openSheet({ title: t('settingsTitle'), subtitle: t('settingsSub'), body: body });
}

function openLogoutConfirm() {
  const html = '<div class="confirm-card" role="dialog" aria-modal="true" aria-labelledby="confirm-title" tabindex="-1">' +
    '<div class="confirm-icon danger">' + icon('log-out') + '</div>' +
    '<h2 class="confirm-title" id="confirm-title">' + esc(t('logoutConfirmTitle')) + '</h2>' +
    '<p class="confirm-text">' + esc(t('logoutConfirmText')) + '</p>' +
    '<div class="confirm-actions">' +
      '<button type="button" class="btn btn-secondary" data-action="sheet-close" data-autofocus>' + esc(t('cancel')) + '</button>' +
      '<button type="button" class="btn btn-danger" id="logout-confirm-btn">' + esc(t('logout')) + '</button>' +
    '</div></div>';

  const sheet = openSheet({ dialog: true, html: html });
  const confirmBtn = $('#logout-confirm-btn', sheet.root);
  confirmBtn.addEventListener('click', async function () {
    if (confirmBtn.disabled) return;
    confirmBtn.disabled = true;
    confirmBtn.innerHTML = '<span class="spinner"></span><span>' + esc(t('loggingOut')) + '</span>';
    try {
      await api('logout', {});
    } catch (err) {
      // Local logout still happens below, even if the network is down.
    }
    clearSessionState();
    showAuthScreen();
    clearLoginError();
  });
}

/* --------------------------------------------------------------------------
   16. ADMIN — STAFF MANAGEMENT
   -------------------------------------------------------------------------- */
function staffLoadingHtml() {
  return '<div class="card loader-card"><span class="spinner spinner-lg"></span><span>' + esc(t('loading')) + '</span></div>';
}

function openStaffManager() {
  if (!isAdmin()) return;
  state.staffList = null;
  const body = '<div class="staff-toolbar">' +
      '<span class="staff-count" id="staff-count">' + esc(t('staffSubtitleLoading')) + '</span>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="add-staff">' + icon('plus') +
      '<span>' + esc(t('addStaff')) + '</span></button>' +
    '</div>' +
    '<div id="staff-list" class="staff-list">' + staffLoadingHtml() + '</div>';
  openSheet({ title: t('staffTitle'), subtitle: t('staffManagementSub'), body: body, className: 'sheet-full' });
  refreshStaffList();
}

async function refreshStaffList() {
  if (!isAdmin()) return;
  const seq = ++state.staffSeq;
  const listEl = $('#staff-list');
  if (!listEl) return;
  listEl.innerHTML = staffLoadingHtml();
  try {
    const data = await api('listStaff', {});
    if (seq !== state.staffSeq || !state.token) return;
    const currentList = $('#staff-list');
    if (!currentList || !document.body.contains(currentList)) return;
    state.staffList = data.staff || [];
    renderStaffList();
  } catch (err) {
    if (seq !== state.staffSeq || !state.token) return;
    const currentList = $('#staff-list');
    if (!currentList || !document.body.contains(currentList)) return;
    currentList.innerHTML = '<div class="card empty-card">' +
      '<div class="empty-icon">' + icon('alert') + '</div>' +
      '<h3 class="empty-title">' + esc(t('loadErrorTitle')) + '</h3>' +
      '<p class="empty-text">' + esc(errorText(err)) + '</p>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="retry-staff">' + esc(t('retry')) + '</button></div>';
  }
}

function staffRowHtml(staff) {
  const balances = staff.balances || { annual: 0, medical: 0, emergency: 0, unpaid: 0 };
  const summary = t('balancesSummary', {
    annual: fmtNumber(balances.annual),
    medical: fmtNumber(balances.medical),
    emergency: fmtNumber(balances.emergency),
    unpaid: fmtNumber(balances.unpaid)
  });
  return '<button type="button" class="staff-row' + (staff.active ? '' : ' is-inactive') + '" data-action="edit-staff" data-staff-id="' + esc(staff.staffId) + '">' +
    '<div class="avatar">' + esc(initials(staff.name)) + '</div>' +
    '<div class="staff-row-main">' +
      '<div class="staff-row-name"><span>' + esc(staff.name) + '</span>' +
        '<span class="badge ' + (staff.active ? 'badge-approved' : 'badge-muted') + '">' +
        esc(staff.active ? t('staffActive') : t('staffDisabled')) + '</span></div>' +
      '<p class="staff-row-meta">' + esc(staff.staffId) + ' · ' + esc(roleLabel(staff.role)) + '</p>' +
      '<p class="staff-row-balances">' + esc(summary) + '</p>' +
    '</div>' + icon('chevron-right') + '</button>';
}

function renderStaffList() {
  const listEl = $('#staff-list');
  if (!listEl) return;
  const staff = state.staffList || [];
  const activeCount = staff.filter(function (s) { return s.active; }).length;
  const countEl = $('#staff-count');
  if (countEl) countEl.textContent = t('staffSubtitle', { total: staff.length, active: activeCount });
  if (!staff.length) {
    listEl.innerHTML = emptyCard('users', t('noStaffTitle'), t('noStaffText'));
    return;
  }
  listEl.innerHTML = staff.map(staffRowHtml).join('');
}

function openStaffForm(staff) {
  if (!isAdmin()) return;
  const existing = !!staff;
  const isSelf = existing && normalizeId(staff.staffId) === normalizeId(state.user.staffId);
  const balances = existing && staff.balances ? staff.balances : { annual: 0, medical: 0, emergency: 0, unpaid: 0 };
  const title = existing ? t('editStaffTitle') : t('addStaffTitle');
  const subtitle = existing ? t('staffFormSubEdit') : t('staffFormSubAdd');

  function roleOption(value, labelKey) {
    const selected = existing ? staff.role === value : value === 'Staff';
    return '<option value="' + value + '"' + (selected ? ' selected' : '') + '>' + esc(t(labelKey)) + '</option>';
  }
  function balanceField(id, key, labelKey) {
    return '<label class="field" for="' + id + '"><span class="field-label">' + esc(t(labelKey)) + '</span>' +
      '<input id="' + id + '" class="input" type="number" inputmode="decimal" step="0.5" min="0" max="365" value="' +
      esc(fmtNumber(balances[key] || 0)) + '"></label>';
  }

  const body = '<form id="staff-form" novalidate>' +
    '<div class="staff-form-card">' +
      '<label class="field" for="sf-staff-id"><span class="field-label">' + esc(t('staffId')) + '</span>' +
        '<input id="sf-staff-id" class="input" type="text" maxlength="20" autocapitalize="characters" autocomplete="off" spellcheck="false" ' +
        'placeholder="e.g. S002" value="' + esc(existing ? staff.staffId : '') + '"' + (existing ? ' readonly' : '') + '>' +
        (existing ? '<p class="field-hint">' + esc(t('staffIdReadonlyHint')) + '</p>' : '') + '</label>' +
      '<label class="field" for="sf-name"><span class="field-label">' + esc(t('staffName')) + '</span>' +
        '<input id="sf-name" class="input" type="text" maxlength="80" autocomplete="off" data-autofocus ' +
        'placeholder="' + esc(t('namePlaceholder')) + '" value="' + esc(existing ? staff.name : '') + '"></label>' +
      '<label class="field" for="sf-role"><span class="field-label">' + esc(t('role')) + '</span>' +
        '<span class="select-wrap"><select id="sf-role" class="select"' + (isSelf ? ' disabled' : '') + '>' +
          roleOption('Staff', 'roleStaff') + roleOption('Manager', 'roleManager') + roleOption('Admin', 'roleAdmin') +
        '</select>' + icon('chevron-down', 'select-chevron') + '</span></label>' +
      '<label class="field" for="sf-pin"><span class="field-label">' + esc(t('pin')) + '</span>' +
        '<span class="input-wrap">' + icon('lock', 'input-icon') +
        '<input id="sf-pin" class="input has-icon" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="off" ' +
        'placeholder="' + esc(existing ? t('pinPlaceholderEdit') : t('pinPlaceholderNew')) + '"></span>' +
        '<p class="field-hint">' + esc(existing ? t('pinEditHint') : t('pinNewHint')) + '</p></label>' +
      (existing
        ? '<div class="switch-row"><div class="switch-copy"><strong>' + esc(t('accountActive')) + '</strong>' +
          '<small>' + esc(t('accountActiveHint')) + '</small></div>' +
          '<label class="switch"><input type="checkbox" class="switch-input" id="sf-active"' + (staff.active ? ' checked' : '') +
          (isSelf ? ' disabled' : '') + '><span class="switch-ui"></span></label></div>'
        : '') +
      (isSelf ? '<p class="field-hint standalone-hint">' + esc(t('selfEditHint')) + '</p>' : '') +
    '</div>' +
    '<p class="form-section-label">' + esc(t('leaveBalances')) + '</p>' +
    '<div class="staff-form-card"><div class="form-grid-2">' +
      balanceField('sf-annual', 'annual', 'balAnnual') +
      balanceField('sf-medical', 'medical', 'balMedical') +
      balanceField('sf-emergency', 'emergency', 'balEmergency') +
      balanceField('sf-unpaid', 'unpaid', 'balUnpaid') +
    '</div></div>' +
    '<div class="form-error staff-form-error" id="staff-error" role="alert" hidden></div>' +
    '</form>';

  const footer = '<button type="button" class="btn btn-secondary" data-action="staff-back">' + esc(t('cancel')) + '</button>' +
    '<button type="submit" form="staff-form" id="staff-submit" class="btn btn-primary">' +
    icon('check') + '<span>' + esc(t('saveStaff')) + '</span></button>';

  const sheet = openSheet({ title: title, subtitle: subtitle, body: body, footer: footer, className: 'sheet-full' });

  const idInput = $('#sf-staff-id', sheet.root);
  const nameInput = $('#sf-name', sheet.root);
  const roleSelect = $('#sf-role', sheet.root);
  const pinInput = $('#sf-pin', sheet.root);
  const activeInput = $('#sf-active', sheet.root);
  const errorBox = $('#staff-error', sheet.root);
  const submitBtn = $('#staff-submit', sheet.root);
  const form = $('#staff-form', sheet.root);
  let saving = false;

  $$('input, select', form).forEach(function (input) {
    input.addEventListener('input', function () { setFormError(errorBox, ''); });
  });

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (saving) return;

    const staffId = existing ? staff.staffId : normalizeId(idInput.value);
    const name = nameInput.value.trim();
    const role = isSelf ? staff.role : roleSelect.value;
    const pin = pinInput.value.trim();
    const active = existing ? (isSelf ? true : !!(activeInput && activeInput.checked)) : true;
    const balanceValues = {};
    const balanceInputs = {
      annual: $('#sf-annual', sheet.root), medical: $('#sf-medical', sheet.root),
      emergency: $('#sf-emergency', sheet.root), unpaid: $('#sf-unpaid', sheet.root)
    };
    const balanceKeys = Object.keys(balanceInputs);
    let balanceError = false;
    balanceKeys.forEach(function (key) {
      const raw = balanceInputs[key].value.trim();
      const n = raw === '' ? 0 : Number(raw);
      if (!isFinite(n) || n < 0 || n > 365) balanceError = true;
      balanceValues[key] = Math.round(n * 100) / 100;
    });

    if (!existing && !/^[A-Z0-9][A-Z0-9._-]{1,19}$/.test(staffId)) {
      setFormError(errorBox, t('errStaffId')); idInput.focus(); return;
    }
    if (name.length < 2 || name.length > 80) {
      setFormError(errorBox, t('errName')); nameInput.focus(); return;
    }
    if ((!existing || pin !== '') && !/^\d{4,8}$/.test(pin)) {
      setFormError(errorBox, t('errPin')); pinInput.focus(); return;
    }
    if (balanceError) {
      setFormError(errorBox, t('errBalance')); return;
    }

    const payload = { staffId: staffId, name: name, role: role, active: active, balances: balanceValues };
    if (pin !== '') payload.pin = pin;

    setFormError(errorBox, '');
    saving = true;
    setSheetLocked(true);
    setButtonBusy(submitBtn, true, t('saving'));
    try {
      const result = existing
        ? await api('updateStaff', payload)
        : await api('createStaff', payload);
      if (!state.token) return;
      saving = false;
      setSheetLocked(false);
      const savedStaff = result.staff;
      if (savedStaff && state.user && normalizeId(savedStaff.staffId) === normalizeId(state.user.staffId)) {
        state.user = savedStaff;
        if (state.home) state.home.user = savedStaff;
        if (state.tab === 'leave' || state.tab === 'claims') state[state.tab] = null;
        if (state.tab === 'home' && state.home) renderHome(state.home);
        else renderUserChrome();
      }
      toast(t(existing ? 'toastStaffUpdated' : 'toastStaffAdded', { name: savedStaff.name }), 'success');
      openStaffManager();
    } catch (err) {
      if (!state.token) return;
      saving = false;
      setSheetLocked(false);
      setButtonBusy(submitBtn, false);
      setFormError(errorBox, errorText(err));
    }
  });
}

/* --------------------------------------------------------------------------
   17. GLOBAL EVENTS + STARTUP
   -------------------------------------------------------------------------- */
function fireAsync(result) {
  if (result && typeof result.then === 'function') {
    result.catch(function (err) {
      if (state.token) toast(errorText(err), 'error');
    });
  }
}

function handleDocumentClick(event) {
  const target = event.target;
  if (!target || !target.closest) return;

  const langBtn = target.closest('[data-set-lang]');
  if (langBtn) {
    setLanguage(langBtn.getAttribute('data-set-lang'));
    return;
  }

  // Bottom navigation tabs and in-page shortcuts (for example "Go to attendance").
  const tabBtn = target.closest('[data-tab]');
  if (tabBtn && !tabBtn.closest('#print-root')) {
    const tab = tabBtn.getAttribute('data-tab');
    if (tab === 'home' || tab === 'attendance' || tab === 'claims' || tab === 'leave') {
      const soft = tab === state.tab && (tab === 'home' || tab === 'attendance') && hasCachedTab(tab);
      loadTab(tab, { soft: soft });
    }
    return;
  }

  const actionEl = target.closest('[data-action]');
  if (!actionEl) return;
  const action = actionEl.getAttribute('data-action');

  switch (action) {
    /* ------------------------------ Shell ------------------------------ */
    case 'refresh':
      if (state.tab === 'claims') {
        fireAsync(refreshClaims(true));
      } else {
        loadTab(state.tab, {
          soft: (state.tab === 'home' || state.tab === 'attendance') && hasCachedTab(state.tab)
        });
      }
      break;
    case 'open-settings':
      openSettingsSheet();
      break;
    case 'sheet-close':
      requestCloseSheet();
      break;
    case 'retry-view':
      loadTab(state.tab, { soft: false });
      break;
    case 'punch':
      openPunchSheet(actionEl.getAttribute('data-mode'));
      break;
    case 'open-staff-admin':
      openStaffManager();
      break;
    case 'add-staff':
      openStaffForm(null);
      break;
    case 'edit-staff': {
      const wanted = normalizeId(actionEl.getAttribute('data-staff-id'));
      const person = (state.staffList || []).filter(function (s) {
        return normalizeId(s.staffId) === wanted;
      })[0];
      if (person) openStaffForm(person);
      else { toast(t('errNotFound'), 'error'); refreshStaffList(); }
      break;
    }
    case 'retry-staff':
      refreshStaffList();
      break;
    case 'staff-back':
      openStaffManager();
      break;
    case 'ask-logout':
      openLogoutConfirm();
      break;

    /* ---------------------------- Month navigation ---------------------------- */
    case 'month-step': {
      const target = actionEl.getAttribute('data-target');
      const step = Number(actionEl.getAttribute('data-step')) || 0;
      if (!step) break;
      if (target === 'attendance') {
        const next = shiftMonth(state.attendanceMonth, step);
        state.attendanceMonth = next;
        state.otTarget = '';
        state.scrollToOt = false;
        if (!state.overtime) { loadTab('attendance', { soft: false }); break; }
        fireAsync(withActionBusy(actionEl, async function () {
          await refreshOvertime(next, '');
        }));
      } else if (target === 'claims') {
        const next = shiftMonth(state.claimsMonth, step);
        state.claimsMonth = next;
        state.highlightLedger = '';
        if (!state.claims) { loadTab('claims', { soft: false }); break; }
        fireAsync(withActionBusy(actionEl, async function () {
          await refreshClaims(true);
        }));
      }
      break;
    }

    /* ------------------------------ OT Claim ------------------------------ */
    case 'ot-add':
      openOtEntrySheet(null);
      break;
    case 'ot-edit': {
      const entryId = actionEl.getAttribute('data-entry-id');
      const ot = state.overtime;
      const entry = ot ? (ot.entries || []).filter(function (e) { return e.id === entryId; })[0] : null;
      if (entry) openOtEntrySheet(entry);
      else { toast(t('errNotFound'), 'error'); refreshOvertime(state.attendanceMonth, state.otTarget); }
      break;
    }
    case 'ot-delete':
      confirmOtDelete(actionEl.getAttribute('data-entry-id'));
      break;
    case 'ot-submit':
      confirmOtSubmit();
      break;
    case 'ot-reopen':
      confirmOtReopen();
      break;
    case 'ot-print':
      printOtClaim();
      break;
    case 'ot-view':
      viewOtForStaff(actionEl.getAttribute('data-staff-id'));
      break;
    case 'ot-back':
      backToMyOvertime();
      break;

    /* ------------------------ Claims: petty cash + personal ------------------------ */
    case 'claims-subtab':
      switchClaimsSubTab(actionEl.getAttribute('data-subtab'));
      break;
    case 'toggle-petty-folder':
    case 'toggle-receipt-folder': {
      const kind = action === 'toggle-petty-folder' ? 'petty' : 'receipts';
      const key = actionEl.getAttribute('data-staff-key') || '';
      if (key) {
        const expanded = actionEl.getAttribute('aria-expanded') === 'true';
        if (!state.claimsOpenFolders) state.claimsOpenFolders = { petty: {}, receipts: {} };
        if (!state.claimsOpenFolders[kind]) state.claimsOpenFolders[kind] = {};
        state.claimsOpenFolders[kind][key] = !expanded;
        renderClaims();
      }
      break;
    }
    case 'petty-new-ledger':
      openPettyLedgerSheet();
      break;
    case 'petty-add-entry':
      openPettyEntrySheet(actionEl.getAttribute('data-ledger-id'), null);
      break;
    case 'petty-edit-entry': {
      const found = findLedgerEntry(actionEl.getAttribute('data-entry-id'));
      if (found) openPettyEntrySheet(found.ledger.id, found.entry);
      else { toast(t('errNotFound'), 'error'); refreshClaims(false); }
      break;
    }
    case 'petty-delete-entry':
      confirmPettyEntryDelete(actionEl.getAttribute('data-entry-id'));
      break;
    case 'petty-submit':
      confirmPettySubmit(actionEl.getAttribute('data-ledger-id'));
      break;
    case 'petty-reopen':
      confirmPettyReopen(actionEl.getAttribute('data-ledger-id'));
      break;
    case 'petty-receive':
      confirmPettyReceive(actionEl.getAttribute('data-ledger-id'));
      break;
    case 'open-petty-ledger': {
      const ledgerId = actionEl.getAttribute('data-id') || '';
      const month = resolveMonth(actionEl.getAttribute('data-month') || state.claimsMonth);
      state.claimsMonth = month;
      state.claimsSubTab = 'petty';
      state.highlightLedger = ledgerId;
      if (state.tab === 'claims' && state.claims) fireAsync(refreshClaims(false));
      else loadTab('claims', { soft: false });
      break;
    }
    case 'claim-new':
      openClaimSheet(null);
      break;
    case 'claim-edit': {
      const claim = findClaim(actionEl.getAttribute('data-claim-id'));
      if (claim) openClaimSheet(claim);
      else { toast(t('errNotFound'), 'error'); refreshClaims(false); }
      break;
    }
    case 'claim-delete':
      confirmClaimDelete(actionEl.getAttribute('data-claim-id'));
      break;
    case 'claims-submit-month':
      confirmClaimsSubmitMonth();
      break;
    case 'claim-review': {
      const claimId = actionEl.getAttribute('data-id') || actionEl.getAttribute('data-claim-id') || '';
      fireAsync(handleClaimReviewClick(claimId, actionEl.getAttribute('data-decision')));
      break;
    }
    case 'claims-print-mine':
      printMyClaims();
      break;
    case 'claims-print-handout':
      if (isManager()) printClaimsHandout();
      break;

    /* ------------------------------ Receipts ------------------------------ */
    case 'view-receipt':
      openReceiptSheet(actionEl.getAttribute('data-receipt-id'));
      break;
    case 'receipt-download': {
      const receiptId = actionEl.getAttribute('data-receipt-id');
      fireAsync(withActionBusy(actionEl, function () { return downloadReceipt(receiptId); }));
      break;
    }
    case 'receipt-retry':
      openReceiptSheet(actionEl.getAttribute('data-receipt-id'));
      break;

    /* ------------------------------ Leave ------------------------------ */
    case 'leave-apply':
      openLeaveApplySheet();
      break;
    case 'leave-cancel':
      confirmLeaveCancel(actionEl.getAttribute('data-leave-id'));
      break;
    case 'leave-review':
      fireAsync(handleLeaveReviewClick(actionEl.getAttribute('data-leave-id'), actionEl.getAttribute('data-decision')));
      break;
    case 'leave-print-blank':
      printLeaveForm(null, null);
      break;
    case 'leave-print': {
      const leaveId = actionEl.getAttribute('data-leave-id');
      const request = findLeaveById(leaveId);
      if (request) {
        printLeaveForm(request, leaveApplicantBalances(request));
      } else {
        toast(t('errNotFound'), 'error');
        if (state.tab === 'leave') refreshLeave();
      }
      break;
    }

    /* ------------------------------ Print view ------------------------------ */
    case 'print-run':
      runPrint();
      break;
    case 'print-back':
      closePrintView();
      break;

    default:
      break;
  }
}

function handleDocumentKeydown(event) {
  if (event.key !== 'Escape') return;
  if (state.sheetOpen) {
    event.preventDefault();
    requestCloseSheet();
    return;
  }
  if (isPrintOpen()) {
    event.preventDefault();
    closePrintView();
  }
}

function bindEvents() {
  const loginForm = $('#login-form');
  if (loginForm) loginForm.addEventListener('submit', handleLoginSubmit);

  const togglePin = $('#toggle-pin');
  if (togglePin) {
    togglePin.addEventListener('click', function () {
      const pinInput = $('#login-pin');
      const show = pinInput.type === 'password';
      pinInput.type = show ? 'text' : 'password';
      updatePinToggleUI(show);
      pinInput.focus();
    });
  }

  ['#login-staff-id', '#login-pin'].forEach(function (selector) {
    const input = $(selector);
    if (input) input.addEventListener('input', function () { clearLoginError(); });
  });

  document.addEventListener('click', handleDocumentClick);
  document.addEventListener('keydown', handleDocumentKeydown);
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.protocol !== 'http:') return;
  navigator.serviceWorker.register('./sw.js').catch(function (err) {
    // The app still works without offline caching (for example on plain HTTP LAN hosting).
    if (window.console && console.warn) console.warn('KipKul service worker was not registered:', err);
  });
}

async function init() {
  loadStoredLanguage();
  applyI18n();
  updateConfigWarning();
  updatePinToggleUI(false);
  bindEvents();
  registerServiceWorker();

  const token = readStoredToken();
  if (token && isApiConfigured()) {
    state.token = token;
    try {
      const home = await api('getHome', {}, { silentAuth: true });
      enterApp(home);
      return;
    } catch (err) {
      state.token = null;
      removeStoredToken();
    }
  }
  state.token = null;
  showAuthScreen();
  clearLoginError();
}

document.addEventListener('DOMContentLoaded', init);
