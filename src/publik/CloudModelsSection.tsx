// publik edition: "Cloud hosted" in Manage models, next to the models on this
// phone. Rows follow ModelRow's layout: name and "In use", one line about the
// model, where it runs, and "Use".
import React from 'react';
import {StyleSheet, View} from 'react-native';
import {observer} from 'mobx-react';
import {useUnistyles} from 'react-native-unistyles';

import {modelCoordinator} from '../antichat/ui/models';
import {Icon, PressableScale, Text} from '../antichat/ui/primitives';
import {Group} from '../antichat/ui/settings/components';
import {publikCloud, type CloudModel} from './cloud';

export const CLOUD_COPY = {
  title: 'Cloud hosted',
  footer:
    'These run in publik’s cloud and use your publik account. Your messages go to publik while one is in use. Private chats always stay on this phone.',
  footerPrivate:
    'Off in this private chat: it always answers on this phone. Start a normal chat to use a cloud model.',
  line: 'Runs in publik’s cloud',
  locked: 'Needs a signed-in publik account',
  use: 'Use',
  inUse: 'In use',
};

export const CloudModelsSection = observer(function CloudModels() {
  if (!publikCloud.key) {
    return null;
  }
  const off = publikCloud.isPrivate;
  return (
    <Group
      testID="models-cloud"
      title={CLOUD_COPY.title}
      footer={off ? CLOUD_COPY.footerPrivate : CLOUD_COPY.footer}>
      {publikCloud.models.map(model => (
        <CloudModelRow
          key={model.id}
          model={model}
          inUse={publikCloud.active && publikCloud.selectedId === model.id}
          disabled={off || publikCloud.isLocked(model.id)}
          locked={publikCloud.isLocked(model.id)}
          onUse={() => pickCloudModel(model.id)}
        />
      ))}
    </Group>
  );
});

/**
 * Picks a cloud model. During first run this also ends it (like the store's
 * Use on a phone model), without starting a download nobody asked for.
 */
function pickCloudModel(id: string): void {
  publikCloud.select(id);
  const {prefs} = modelCoordinator();
  if (!prefs.started) {
    prefs.set({started: true, holdDownload: true});
  }
}

export function CloudModelRow({
  model,
  inUse,
  disabled,
  locked,
  onUse,
}: {
  model: CloudModel;
  inUse: boolean;
  disabled: boolean;
  locked: boolean;
  onUse: () => void;
}) {
  const {theme} = useUnistyles();
  const canUse = !inUse && !disabled;
  const line = locked ? CLOUD_COPY.locked : CLOUD_COPY.line;
  return (
    <View
      style={[
        fixed.row,
        disabled && fixed.greyed,
        {
          gap: theme.spacing.xs,
          paddingStart: theme.spacing.lg,
          paddingEnd: theme.spacing.md,
          paddingVertical: theme.spacing.sm,
        },
      ]}>
      <PressableScale
        testID={`cloud-model-row-${model.id}`}
        accessibilityRole="button"
        accessibilityLabel={[
          model.name,
          inUse ? CLOUD_COPY.inUse : null,
          model.description,
          line,
        ]
          .filter(Boolean)
          .join(', ')}
        accessibilityState={{selected: inUse, disabled: !canUse && !inUse}}
        scale={false}
        disabled={!canUse}
        onPress={onUse}
        style={[
          fixed.grow,
          {gap: theme.spacing.xxs, paddingVertical: theme.spacing.xs},
        ]}>
        <View
          style={[
            fixed.wrapLine,
            {columnGap: theme.spacing.sm, rowGap: theme.spacing.xxs},
          ]}>
          <Text variant="body" numberOfLines={1} style={fixed.shrink}>
            {model.name}
          </Text>
          {inUse ? (
            <View
              testID={`cloud-model-in-use-${model.id}`}
              style={[
                fixed.line,
                fixed.badge,
                {
                  gap: theme.spacing.xs,
                  paddingHorizontal: theme.spacing.sm,
                  borderRadius: theme.radii.pill,
                  backgroundColor: theme.colors.accentSoft,
                },
              ]}>
              <Icon
                name="check"
                size={12}
                color="onAccentSoft"
                strokeWidth={3}
              />
              <Text variant="caption" color="onAccentSoft">
                {CLOUD_COPY.inUse}
              </Text>
            </View>
          ) : null}
        </View>
        {model.description ? (
          <Text variant="footnote" color="textSecondary" numberOfLines={1}>
            {model.description}
          </Text>
        ) : null}
        <View style={[fixed.line, {gap: theme.spacing.xs}]}>
          <Icon name="web" size={12} color="textSecondary" />
          <Text variant="footnote" color="textPrimary" style={fixed.shrink}>
            {line}
          </Text>
        </View>
      </PressableScale>
      {canUse ? (
        <PressableScale
          testID={`cloud-model-use-${model.id}`}
          accessibilityRole="button"
          accessibilityLabel={`${CLOUD_COPY.use}, ${model.name}`}
          haptic
          hitSlop={8}
          onPress={onUse}
          style={{
            paddingHorizontal: theme.spacing.md,
            paddingVertical: theme.spacing.xs + 2,
            borderRadius: theme.radii.pill,
            backgroundColor: theme.colors.accentSoft,
          }}>
          <Text variant="footnote" color="onAccentSoft" style={fixed.strong}>
            {CLOUD_COPY.use}
          </Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

const fixed = StyleSheet.create({
  row: {minHeight: 64, flexDirection: 'row', alignItems: 'center'},
  greyed: {opacity: 0.45},
  grow: {flex: 1},
  wrapLine: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center'},
  line: {flexDirection: 'row', alignItems: 'center'},
  badge: {paddingVertical: 2},
  shrink: {flexShrink: 1},
  strong: {fontWeight: '600'},
});
