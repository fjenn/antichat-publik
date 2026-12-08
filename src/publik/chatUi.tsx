// publik edition: what the chat shows differently while a cloud model answers.
import React, {useEffect, useReducer} from 'react';
import {StyleSheet, View} from 'react-native';
import {reaction} from 'mobx';
import {useUnistyles} from 'react-native-unistyles';

import type {PortError} from '../antichat/contracts';
import {PressableScale, Text} from '../antichat/ui/primitives';
import {publikCloud} from './cloud';
import {parsePublikError} from './engine';

export const CLOUD_HINT = 'Answers come from publik’s cloud model.';
const SWITCH_HINT = 'Or pick a model on this phone in Manage models.';
const TOP_UP = 'Add publik credit';

/** The greeting's second line while a cloud model answers; null: the app's own line. */
export function usePublikGreetingHint(): string | null {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => reaction(() => publikCloud.active, refresh), []);
  return publikCloud.active ? CLOUD_HINT : null;
}

/** publik's own message for a failed answer, or null for every other error. */
export function publikErrorMessage(
  error: PortError | undefined,
): string | null {
  return parsePublikError(error?.detail)?.message ?? null;
}

/**
 * Under a publik error: the one link (top_up_url, never a plan or a price on a
 * phone) and the way back to the phone's model.
 */
export function PublikErrorExtra({error}: {error: PortError | undefined}) {
  const {theme} = useUnistyles();
  const info = parsePublikError(error?.detail);
  if (!info) {
    return null;
  }
  const url = info.url;
  return (
    <View
      testID="publik-error-extra"
      style={[
        fixed.wrapLine,
        {
          columnGap: theme.spacing.md,
          rowGap: theme.spacing.xs,
          paddingHorizontal: theme.spacing.md,
          paddingTop: theme.spacing.sm,
        },
      ]}>
      {url ? (
        <PressableScale
          testID="publik-top-up"
          accessibilityRole="link"
          hitSlop={8}
          onPress={() => {
            const {openInAppBrowser} =
              require('../antichat/ui/settings/openLink') as typeof import('../antichat/ui/settings/openLink');
            openInAppBrowser(url).catch(() => undefined);
          }}>
          <Text variant="calloutStrong" color="accent">
            {TOP_UP}
          </Text>
        </PressableScale>
      ) : null}
      <Text variant="footnote" color="textSecondary" style={fixed.shrink}>
        {SWITCH_HINT}
      </Text>
    </View>
  );
}

const fixed = StyleSheet.create({
  wrapLine: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center'},
  shrink: {flexShrink: 1},
});
