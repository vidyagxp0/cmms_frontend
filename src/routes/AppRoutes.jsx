import { Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";

import ProtectedRoute from "./ProtectedRoute";
import SessionTimeout from "../components/common/SessionTimeout/SessionTimeout";
// Area-split route chunks; see workspaces.js (also used for preloading).
import {
    AdminWorkspace as AdminRoutes,
    UserWorkspace as UserRoutes,
    LoginPage as Login,
    NotFoundPage as NotFound,
} from "./workspaces";

function AppRoutes() {
    return (
        <Suspense fallback={null}>
        <Routes>
            {/* Default Route */}
            <Route
                path="/"
                element={<Navigate to="/login" replace />}
            />

            {/* Public Routes */}
            <Route
                path="/login"
                element={<Login />}
            />

            {/* Admin Routes */}
            <Route
                path="/admin/*"
                element={
                    <ProtectedRoute
                        tokenKey="admin_token"
                        authType="Admin"
                        allowedRoles={["Admin"]}
                    >
                    <SessionTimeout tokenKey="admin_token" />
                        <AdminRoutes />
                    </ProtectedRoute>
                }
            />

            {/* User Routes */}
            <Route
                path="/user/*"
                element={
                    <ProtectedRoute
                        tokenKey="user_token"
                        authType="User"
                    >
                    <SessionTimeout tokenKey="user_token" />
                        <UserRoutes />
                    </ProtectedRoute>
                }
            />

            {/* 404 */}
            <Route
                path="/404"
                element={<NotFound />}
            />

            {/* Unknown Route */}
            <Route
                path="*"
                element={<Navigate to="/404" replace />}
            />
        </Routes>
        </Suspense>
    );
}

export default AppRoutes;