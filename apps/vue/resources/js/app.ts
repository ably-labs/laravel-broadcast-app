import { createInertiaApp } from '@inertiajs/vue3';
import { createApp } from 'vue';
import InviteRoot from '@/components/chat/InviteRoot.vue';
import { initializeTheme } from '@/composables/useAppearance';
import AppLayout from '@/layouts/AppLayout.vue';
import AuthLayout from '@/layouts/AuthLayout.vue';
import SettingsLayout from '@/layouts/settings/Layout.vue';
import { initializeFlashToast } from '@/lib/flashToast';
import { configureEcho } from '@ably/laravel-echo-vue';

// Echo runs only in the browser; skip configureEcho during SSR: https://github.com/ably-forks/laravel-echo/blob/cbb2b19aa452b69fff87a85e57dd5ce0ebdc9337/packages/vue/README.md#server-side-rendering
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
    withApp: (app, { ssr, page }) => {
        // The toasts and the invite listener live in an app of their own beside the pages, so the user channel
        // stays attached while the user moves between pages. A hot reload runs this again, so the old one goes first.
        if (!ssr) {
            const host = document.createElement('div');
            document.body.append(host);
            const inviteApp = createApp(InviteRoot, {
                initialUserId: page.props.auth?.user?.id ?? null,
            });
            inviteApp.mount(host);
            import.meta.hot?.dispose(() => {
                inviteApp.unmount();
                host.remove();
            });
        }

        app.directive('focus', {
            mounted: (el: HTMLElement, shouldFocus) => {
                if (shouldFocus.value !== false) {
                    el.focus();
                }
            },
        });
    },
    progress: {
        color: '#4B5563',
    },
});

// This will set light / dark mode on page load...
initializeTheme();

// This will listen for flash toast data from the server...
initializeFlashToast();
