import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar, AuthModal, PsgLoginGate, ToastBanner, Footer } from './components/BrandAndLayout';
import ResourceDetailModal from './components/ResourceDetailModal';
import PaymentCheckoutModal from './components/PaymentCheckoutModal';
import CampusChatbot from './components/CampusChatbot';
import { isPsgCollegeEmail } from './data/mockData';
import HomePage from './pages/HomePage';
import MarketplacePage from './pages/MarketplacePage';
import { AllDepartmentsPage, DepartmentHubDetail } from './pages/DepartmentsPage';
import {
  UploadResourcePage,
  DonatePage,
  ExchangePage,
  BorrowPage,
  RequestsBoardPage,
} from './pages/WorkflowsPage';
import CommunityPage from './pages/CommunityPage';
import DashboardPage from './pages/DashboardPage';
import ImpactPage from './pages/ImpactPage';
import AdminPage from './pages/AdminPage';
import ActivityMonitorPage from './pages/ActivityMonitorPage';
import ThreeInspectorPage from './pages/ThreeInspectorPage';
import NetworkSecurityPage from './pages/NetworkSecurityPage';
import type { ResourceItem } from './types';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

function AppShell() {
  const { user, sessionChecked, quickCheckoutRequest, closeQuickCheckout } = useApp();
  const [selectedResource, setSelectedResource] = useState<ResourceItem | null>(null);

  if (!sessionChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#070615] text-slate-200">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-2 border-purple-500 border-t-teal-300 animate-spin" />
          <p className="text-xs text-slate-400">Verifying PSG iTech session...</p>
        </div>
      </div>
    );
  }

  if (!user || !isPsgCollegeEmail(user.email)) {
    return (
      <>
        <PsgLoginGate />
        <ToastBanner />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col text-slate-100">
      <ScrollToTop />
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage onSelectResource={setSelectedResource} />} />
          <Route path="/marketplace" element={<MarketplacePage onSelectResource={setSelectedResource} />} />
          <Route path="/departments" element={<AllDepartmentsPage />} />
          <Route path="/departments/:code" element={<DepartmentHubDetail onSelectResource={setSelectedResource} />} />
          <Route path="/upload" element={<UploadResourcePage />} />
          <Route path="/donate" element={<DonatePage onSelectResource={setSelectedResource} />} />
          <Route path="/exchange" element={<ExchangePage onSelectResource={setSelectedResource} />} />
          <Route path="/borrow" element={<BorrowPage onSelectResource={setSelectedResource} />} />
          <Route path="/requests" element={<RequestsBoardPage />} />
          <Route path="/community" element={<CommunityPage />} />
          <Route path="/dashboard" element={<DashboardPage onSelectResource={setSelectedResource} />} />
          <Route path="/impact" element={<ImpactPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/activity-monitor" element={<ActivityMonitorPage />} />
          <Route path="/3d-inspector" element={<ThreeInspectorPage />} />
          <Route path="/network-security" element={<NetworkSecurityPage />} />
          <Route path="/network-security/firewall" element={<NetworkSecurityPage initialTab="firewall" />} />
          <Route path="/network-security/dns" element={<NetworkSecurityPage initialTab="dns" />} />
          <Route path="/network-security/history" element={<NetworkSecurityPage initialTab="history" />} />
          <Route path="/network-security/admin" element={<NetworkSecurityPage initialTab="admin" />} />
          <Route path="*" element={<HomePage onSelectResource={setSelectedResource} />} />
        </Routes>
      </main>
      <Footer />
      <ResourceDetailModal item={selectedResource} onClose={() => setSelectedResource(null)} />
      <PaymentCheckoutModal
        request={quickCheckoutRequest}
        onClose={closeQuickCheckout}
        onSuccess={closeQuickCheckout}
      />
      <CampusChatbot />
      <AuthModal />
      <ToastBanner />
    </div>
  );
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMsg: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }

  static getDerivedStateFromError(error: unknown) {
    return {
      hasError: true,
      errorMsg: error instanceof Error ? error.message : 'Unexpected display error.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#070615] text-slate-100 p-6">
          <div className="max-w-md w-full rounded-3xl bg-[#110E28] border border-purple-500/35 p-6 text-center space-y-4">
            <h1 className="text-xl font-black text-white">RE:SOURCE Temporarily Interrupted</h1>
            <p className="text-xs text-slate-300">{this.state.errorMsg}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl gradient-btn text-xs font-bold text-white"
            >
              Reload Website
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <AppProvider>
          <AppShell />
        </AppProvider>
      </BrowserRouter>
    </AppErrorBoundary>
  );
}
