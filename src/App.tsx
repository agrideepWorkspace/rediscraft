/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RedisStreamProvider } from './hooks/useRedisStream';
import { StudioLayout } from './components/StudioLayout';
import { StudioHomePage } from './pages/StudioHomePage';
import { ExecutionConsolePage } from './pages/ExecutionConsolePage';
import { CurriculumPage } from './pages/CurriculumPage';
import { DatabaseInspectorPage } from './pages/DatabaseInspectorPage';

export default function App() {
  return (
    <RedisStreamProvider>
      <BrowserRouter>
        <StudioLayout>
          <Routes>
            <Route path="/" element={<StudioHomePage />} />
            <Route path="/console" element={<ExecutionConsolePage />} />
            <Route path="/curriculum" element={<CurriculumPage />} />
            <Route path="/database" element={<DatabaseInspectorPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </StudioLayout>
      </BrowserRouter>
    </RedisStreamProvider>
  );
}
