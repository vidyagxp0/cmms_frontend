import { Suspense, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import AdminHeader from "./AdminHeader";
import AdminSidebar from "./AdminSidebar";
import PageLoader from "../../common/PageLoader/PageLoader";
import ErrorBoundary from "../../common/ErrorBoundary/ErrorBoundary";
import { prefetchAllPages } from "../../../routes/lazyPage";

function AdminLayout() {
    const [collapsed, setCollapsed] = useState(false);
    const location = useLocation();

    useEffect(() => {
        const timer = setTimeout(prefetchAllPages, 2000);
        return () => clearTimeout(timer);
    }, []);

    return (
        <div className="min-h-screen overflow-x-hidden bg-[#F5F8F6]">
            <AdminSidebar collapsed={collapsed} setCollapsed={setCollapsed} />

            <div
                className={`min-h-screen min-w-0 overflow-x-hidden transition-[margin] duration-300 ease-out ${
                    collapsed ? "ml-[65px]" : "ml-[230px]"
                }`}
            >
                <AdminHeader />

                <main className="pt-[72px]">
                    <div className="min-h-[calc(100vh-72px)] min-w-0 w-full px-5 pt-3 pb-6 sm:px-6 lg:px-7">
                        <ErrorBoundary variant="page" resetKey={location.pathname}>
                            <Suspense fallback={<PageLoader />}>
                                <Outlet />
                            </Suspense>
                        </ErrorBoundary>
                    </div>
                </main>
            </div>
        </div>
    );
}

export default AdminLayout;