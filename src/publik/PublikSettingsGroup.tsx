// publik edition: Settings > publik. The account, cloud use and Sign out.
// Use is shown only as a share of the plan, never as money.
import React, {useEffect, useRef} from 'react';
import {observer} from 'mobx-react';

import type {SheetHandle} from '../antichat/ui/primitives';
import {ConfirmSheet, Group, Row} from '../antichat/ui/settings/components';
import {publikCloud} from './cloud';
import {showGateAgain} from './PublikGate';
import {signOut} from './publik';

export const SETTINGS_COPY = {
  title: 'publik',
  account: 'Account',
  signedIn: 'Signed in',
  used: 'Cloud use this month',
  signOut: 'Sign out',
  signOutTitle: 'Sign out of publik?',
  signOutMessage:
    'AntiChat asks you to sign in with publik again before it opens. Your chats stay on this phone.',
  cancel: 'Cancel',
};

/** Sign out: back to the phone's model, forget the key, show the gate again. */
export async function signOutOfPublik(): Promise<void> {
  await publikCloud.stop();
  await signOut();
  showGateAgain();
}

export const PublikSettingsGroup = observer(function PublikSettings() {
  const confirm = useRef<SheetHandle>(null);
  useEffect(() => {
    publikCloud.refresh().catch(() => undefined);
  }, []);
  const used = publikCloud.usedPercent;
  return (
    <>
      <Group title={SETTINGS_COPY.title}>
        <Row
          testID="publik-account"
          icon="person"
          title={SETTINGS_COPY.account}
          value={
            publikCloud.handle
              ? `@${publikCloud.handle}`
              : SETTINGS_COPY.signedIn
          }
        />
        {used !== null ? (
          <Row
            testID="publik-used"
            icon="sparkles"
            title={SETTINGS_COPY.used}
            value={`${Math.round(used)}%`}
          />
        ) : null}
        <Row
          testID="publik-sign-out"
          title={SETTINGS_COPY.signOut}
          destructive
          onPress={() => {
            confirm.current?.present().catch(() => undefined);
          }}
        />
      </Group>
      <ConfirmSheet
        ref={confirm}
        testID="publik-sign-out-confirm"
        title={SETTINGS_COPY.signOutTitle}
        message={SETTINGS_COPY.signOutMessage}
        confirmLabel={SETTINGS_COPY.signOut}
        cancelLabel={SETTINGS_COPY.cancel}
        destructive
        onConfirm={() => {
          signOutOfPublik().catch(() => undefined);
        }}
      />
    </>
  );
});
