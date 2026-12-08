import { createInertiaApp } from '@inertiajs/svelte';
import { mount } from 'svelte';
import InviteRoot from '@/components/chat/InviteRoot.svelte';
import AppLayout from '@/layouts/AppLayout.svelte';
import AuthLayout from '@/layouts/AuthLayout.svelte';
import SettingsLayout from '@/layouts/settings/Layout.svelte';
import { initializeFlashToast } from '@/lib/flash-toast';
import { initializeTheme } from '@/lib/theme.svelte';
import { configureEcho } from '@ably/laravel-echo-svelte';

configureEcho({
    broadcaster: 'ably',
    ...(import.meta.env.VITE_ABLY_ENDPOINT
        ? { endpoint: import.meta.env.VITE_ABLY_ENDPOINT }
        : {}),
});

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

void createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    layout: (name) => {
        switch (true) {
            case name === 'Welcome':
                return null;
            case name.startsWith('auth/'):
                return AuthLayout;
            case name.startsWith('settings/'):
                return [AppLayout, SettingsLayout];
            default:
                return AppLayout;
        }
    },
    withApp(context, { ssr, page }) {
        // The toasts and the invite listener live in an app of their own beside the pages, so the user channel
        // stays attached while the user moves between pages. The host is reused when the module is evaluated again
        // (hot reload), so there is only ever one.
        if (!ssr) {
            const host =
                document.getElementById('invite-root') ??
                document.body.appendChild(
                    Object.assign(document.createElement('div'), {
                        id: 'invite-root',
                    }),
                );
            host.replaceChildren();
            mount(InviteRoot, {
                target: host,
                context,
                props: { initialUserId: page.props.auth?.user?.id ?? null },
            });
        }
    },
    progress: {
        color: '#4B5563',
    },
});

// This will set light / dark mode on page load...
initializeTheme();

// This will listen for flash toast data from the server...
initializeFlashToast();
