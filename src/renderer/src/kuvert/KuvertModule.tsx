import { ADMIN_ROLE } from "@/core/connection/roles";
import { ModuleLayout } from "@/core/layout/ModuleLayout";
import { NotFound } from "@/core/layout/fallbacks/NotFound";
import { RoleRoute } from "@/core/layout/fallbacks/NotPermitted";
import React from "react";
import { Route, Routes, Navigate } from "react-router-dom";
import { MailboxSyncs } from "./components/useMailboxSyncs";
import AccountPage from "./pages/AccountPage";
import AccountsPage from "./pages/AccountsPage";
import CategoryPage from "./pages/CategoryPage";
import ChangesPage from "./pages/ChangesPage";
import FolderPage from "./pages/FolderPage";
import HomePage from "./pages/HomePage";
import MessagePage from "./pages/MessagePage";
import OutboxPage from "./pages/OutboxPage";
import OutgoingPage from "./pages/OutgoingPage";
import ProviderPage from "./pages/ProviderPage";
import ProvidersPage from "./pages/ProvidersPage";
import SearchPage from "./pages/SearchPage";
import SmartMailboxPage from "./pages/SmartMailboxPage";
import TaskListPage from "./pages/TaskListPage";
import TaskPage from "./pages/TaskPage";
import TasksPage from "./pages/TasksPage";
import ThreadPage from "./pages/ThreadPage";
import TrashPage from "./pages/TrashPage";
import { SMART_MAILBOXES } from "./smartMailboxes";
import CategoriesPage from "./pages/CategoriesPage";
import TaskListsPage from "./pages/TaskListsPage";

export const KuvertModule: React.FC = () => (
  <>
    <MailboxSyncs />
    <ModuleLayout>
      <Routes>
        <Route path="home" element={<HomePage />} />
        <Route path="accounts" element={<AccountsPage />} />
        <Route path="accounts/:id" element={<AccountPage />} />
        <Route path="folders/:id" element={<FolderPage />} />
        <Route path="threads/:id" element={<ThreadPage />} />
        <Route path="messages/:id" element={<MessagePage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="outbox" element={<OutboxPage />} />
        <Route path="outbox/:id" element={<OutgoingPage />} />
        <Route path="categories/:id" element={<CategoryPage />} />
        <Route path="changes" element={<ChangesPage />} />
        <Route path="tasks" element={<TasksPage />} />
        <Route path="tasks/:id" element={<TaskPage />} />
        <Route path="tasklists/:id" element={<TaskListPage />} />
        <Route path="providers" element={<RoleRoute roles={ADMIN_ROLE}><ProvidersPage /></RoleRoute>} />
        <Route path="providers/:id" element={<RoleRoute roles={ADMIN_ROLE}><ProviderPage /></RoleRoute>} />
        {SMART_MAILBOXES.map((mailbox) =>
          mailbox.path ? (
            <Route key={mailbox.key} path={mailbox.path} element={<SmartMailboxPage key={mailbox.key} mailbox={mailbox} />} />
          ) : (
            <Route key={mailbox.key} index element={<SmartMailboxPage key={mailbox.key} mailbox={mailbox} />} />
          ),
        )}
        <Route path="categories" element={<CategoriesPage />} />
        <Route path="tasklists" element={<TaskListsPage />} />
        <Route path="deleted" element={<TrashPage />} />
        {/* Folders are an account's; threads and messages are read in the mailboxes. */}
        <Route path="folders" element={<Navigate to="../accounts" relative="path" replace />} />
        <Route path="threads" element={<Navigate to=".." relative="path" replace />} />
        <Route path="messages" element={<Navigate to=".." relative="path" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </ModuleLayout>
  </>
);

export default KuvertModule;
