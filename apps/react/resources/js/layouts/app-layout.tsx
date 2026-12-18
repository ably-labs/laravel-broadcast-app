import { usePage, WhenMounted } from '@inertiajs/react';
import { ConnectionBar } from '@/components/chat/connection-bar';
import { InviteSwitch } from '@/components/chat/invite-switch';
import { OnlineMembers } from '@/components/chat/online-members';
import AppLayoutTemplate from '@/layouts/app/app-sidebar-layout';
import type { BreadcrumbItem } from '@/types';

export default function AppLayout({
    breadcrumbs = [],
    children,
}: {
    breadcrumbs?: BreadcrumbItem[];
    children: React.ReactNode;
}) {
    const { auth } = usePage().props;

    // The layout stays mounted across visits between its pages, so the connection bar and the
    // "Online" presence channel persist; logging out leaves the layout, which leaves the channel.
    return (
        <AppLayoutTemplate breadcrumbs={breadcrumbs}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pt-2 text-sm">
                {/* Echo row, rendered only after mount in the browser: https://inertiajs.com/docs/v3/advanced/server-side-rendering#client-only-components */}
                <WhenMounted>
                    <ConnectionBar />
                    {auth.user && (
                        <>
                            <OnlineMembers />
                            <InviteSwitch />
                        </>
                    )}
                </WhenMounted>
            </div>
            {children}
        </AppLayoutTemplate>
    );
}
