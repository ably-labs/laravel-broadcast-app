import { createInertiaApp } from '@inertiajs/react';
import { InviteRoot } from '@/components/chat/invite-listener';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initializeTheme } from '@/hooks/use-appearance';
import AppLayout from '@/layouts/app-layout';
import AuthLayout from '@/layouts/auth-layout';
import SettingsLayout from '@/layouts/settings/layout';
import { configureEcho } from '@ably/laravel-echo-react';

// Echo runs only in the browser; skip configureEcho during SSR: https://github.com/ably-forks/laravel-echo/blob/cbb2b19aa452b69fff87a85e57dd5ce0ebdc9337/packages/react/README.md#server-side-rendering
if (typeof window !== 'undefined') {
    configureEcho({
        broadcaster: 'ably',
        ...(import.meta.env.VITE_ABLY_ENDPOINT
            ? { endpoint: import.meta.env.VITE_ABLY_ENDPOINT }
            : {}),
    });
}

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

void createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    layout: (name) => {
        switch (true) {
            case name === 'welcome':
                return null;
            case name.startsWith('auth/'):
                return AuthLayout;
            case name.startsWith('settings/'):
                return [AppLayout, SettingsLayout];
            default:
                return AppLayout;
        }
    },
    strictMode: true,
    withApp(app, { page }) {
        return (
            <TooltipProvider delayDuration={0}>
                {app}
                <Toaster />
                {/* Outside the pages, so the user channel for invites stays attached from one page to the next */}
                <InviteRoot initialUserId={page.props.auth?.user?.id ?? null} />
            </TooltipProvider>
        );
    },
    progress: {
        color: '#4B5563',
    },
});

// This will set light / dark mode on load...
initializeTheme();
