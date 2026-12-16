import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';

const DashboardLayout = () => {
  const location = useLocation();

  return (
    <div className="flex h-screen bg-[#f8f9fa] overflow-hidden">
      <div className="flex-1 flex flex-col relative min-h-screen">
        <Navbar />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 pb-8">
          <div key={location.pathname} className="page-enter">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
