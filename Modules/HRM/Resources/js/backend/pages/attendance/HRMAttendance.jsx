import { CalendarCheck, CalendarRange, Plus, Sun } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";

import TabsPage, { TabsContent } from "@backend/components/tab/TabsPage";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";


import DailyAttendanceTab from "./components/DailyAttendanceTab";
import MonthlySheetTab from "./components/MonthlySheetTab";
import openAttendanceEntryModal from "./components/openAttendanceEntryModal";
import ShiftsTab from "./components/ShiftsTab";
import { PageHeader } from "../../components/PageChrome";

const TABS = [
    { value: "daily", label: "Daily Attendance", icon: CalendarCheck },
    { value: "monthly", label: "Monthly Sheet", icon: CalendarRange },
    { value: "shifts", label: "Shift Assignments", icon: Sun },
];

export default function HRMAttendance() {
    const can = useCan();
    const canManage = can("hrm-attendance-approve");
    const [activeTab, setActiveTab] = useState("daily");
    const [refreshKey, setRefreshKey] = useState(0);
    const [searchParams, setSearchParams] = useSearchParams();
    const selectedDate = validDate(searchParams.get("date")) || getToday();

    const openDailyAttendance = (date) => {
        setActiveTab("daily");
        setSearchParams((currentParams) => {
            const nextParams = new URLSearchParams(currentParams);
            nextParams.delete("tab");
            nextParams.set("date", date);
            return nextParams;
        }, { replace: true });
    };

    const changeDailyDate = (date) => {
        setSearchParams((currentParams) => {
            const nextParams = new URLSearchParams(currentParams);
            nextParams.set("date", date);
            return nextParams;
        }, { replace: true });
    };

    const openAddAttendance = () => {
        openAttendanceEntryModal({
            requireReason: true,
            onSaved: () => setRefreshKey((current) => current + 1),
        });
    };

    return (
        <div className="space-y-5">
            <PageHeader
                title="Attendance"
                description="Manage daily attendance, review monthly records, and assign employee shifts."
                actions={canManage && (
                    <Button type="button" className="gap-2" onClick={openAddAttendance}>
                        <Plus size={16} /> Add Attendance
                    </Button>
                )}
            />

            <TabsPage
                tabs={TABS}
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                urlParam="tab"
                contentClassName="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
                <TabsContent value="daily"><DailyAttendanceTab initialDate={selectedDate} onDateChange={changeDailyDate} refreshKey={refreshKey} canManage={canManage} /></TabsContent>
                <TabsContent value="monthly"><MonthlySheetTab onOpenDaily={openDailyAttendance} refreshKey={refreshKey} canManage={canManage} /></TabsContent>
                <TabsContent value="shifts"><ShiftsTab /></TabsContent>
            </TabsPage>
        </div>
    );
}

function validDate(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(value || "") ? value : "";
}

function getToday() {
    return getAdminDateInputValue();
}
