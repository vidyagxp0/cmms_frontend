import { Toaster } from "sonner";
import AppRoutes from "./routes/AppRoutes";
import NetworkStatusModal from "./components/common/NetworkStatus/Networkstatusmodal";
import ErrorBoundary from "./components/common/ErrorBoundary/ErrorBoundary";

function App() {
  return (
    <>
      <Toaster position="top-right" richColors />
      {/* Each part gets its own boundary so a failure in one never blanks the others. */}
      <ErrorBoundary variant="page">
        <NetworkStatusModal />
      </ErrorBoundary>
      <ErrorBoundary variant="app">
        <AppRoutes />
      </ErrorBoundary>
    </>
  );
}

export default App;
