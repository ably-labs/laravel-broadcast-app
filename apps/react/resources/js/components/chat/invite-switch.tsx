import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { setDnd, useInvite } from '@/lib/invite';

const LABELS = {
    connecting: 'connecting...',
    listening: 'on',
    dnd: 'off (do not disturb)',
};

/** The Do not disturb switch and whether invites can reach this user. The listener itself is InviteListener. */
export function InviteSwitch() {
    const { dnd, subscribed } = useInvite();
    const state = !subscribed ? 'connecting' : dnd ? 'dnd' : 'listening';

    return (
        <>
            <Label className="gap-2">
                <Checkbox
                    data-testid="dnd"
                    checked={dnd}
                    onCheckedChange={(checked) => setDnd(checked === true)}
                />
                Do not disturb
            </Label>
            <span data-testid="invite-state" data-state={state}>
                Invites: {LABELS[state]}
            </span>
        </>
    );
}
