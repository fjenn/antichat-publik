// PublikGate.tsx — draws the gate's screens before the app. The gate (which screen, when, the words) is in publik.ts.
// publik edition: AntiChat's look (its theme and primitives, light and dark), the module's words and behaviour.
// Nothing of AntiChat renders before the gate passes: the app is this component's child.
import '../antichat/theme/unistyles';

import React, {useEffect, useState, type ReactNode} from 'react';
import {
  ActivityIndicator,
  LogBox,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import {useUnistyles} from 'react-native-unistyles';

import {Button, Text} from '../antichat/ui/primitives';
import {
  ensureSignedIn,
  selfTest,
  type GateAction,
  type GateResult,
  type GateScreen,
} from './publik';
import {applyPublikCopy} from './copy';
import {PublikSignIn} from './PublikSignIn';

// As in AntiChatApp: the debug warning toast would sit on the gate's button.
LogBox.ignoreAllLogs(true);

const regateListeners = new Set<() => void>();

/** After Sign out: the gate shows Sign in with publik again (the app unmounts). */
export function showGateAgain(): void {
  regateListeners.forEach(listener => listener());
}

let selfTestLogged = false;

/** Test builds (PUBLIK_SELF_TEST=1 at bundle time): log the module's self-test line once. */
async function logSelfTest(): Promise<void> {
  if (
    selfTestLogged ||
    typeof __PUBLIK_SELF_TEST__ === 'undefined' ||
    !__PUBLIK_SELF_TEST__
  ) {
    return;
  }
  selfTestLogged = true;
  console.log(await selfTest());
}

export function PublikGate({
  children,
  onPassed,
}: {
  children: ReactNode;
  onPassed?: (gate: GateResult) => void;
}) {
  useState(applyPublikCopy);
  const [shown, setShown] = useState<{
    screen: GateScreen;
    press: (a: GateAction) => void;
  } | null>(null);
  const [view, setView] = useState<{
    url: string;
    end: (result: 'done' | 'closed') => void;
  } | null>(null);
  const [passed, setPassed] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    const again = () => {
      setShown(null);
      setView(null);
      setPassed(false);
      setRound(r => r + 1);
    };
    regateListeners.add(again);
    return () => {
      regateListeners.delete(again);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    logSelfTest()
      .catch(() => undefined)
      .then(() =>
        ensureSignedIn({
          show: screen =>
            new Promise(press => {
              if (alive) {
                setShown({screen, press});
              }
            }),
          // Sign in with publik inside the app: publik's page in a full-screen web view. No browser opens.
          signIn: url =>
            new Promise(end => {
              if (alive) {
                setView({
                  url,
                  end: result => {
                    setView(null);
                    end(result);
                  },
                });
              }
            }),
        }),
      )
      .then(gate => {
        if (!alive) {
          return;
        }
        setPassed(true);
        onPassed?.(gate);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  if (passed) {
    return <>{children}</>;
  }
  return (
    <GateView
      screen={shown?.screen ?? null}
      onPress={action => shown?.press(action)}>
      {view ? <PublikSignIn url={view.url} onEnd={view.end} /> : null}
    </GateView>
  );
}

/** One gate screen, drawn like AntiChat's welcome screen. */
export function GateView({
  screen,
  onPress,
  children,
}: {
  screen: GateScreen | null;
  onPress: (action: GateAction) => void;
  children?: ReactNode;
}) {
  const {theme, rt} = useUnistyles();
  const page = {
    flex: 1,
    backgroundColor: theme.colors.background,
    paddingTop: rt.insets.top,
    paddingBottom:
      Math.max(rt.insets.bottom, theme.spacing.lg) + theme.spacing.sm,
    paddingHorizontal: theme.spacing.xxl,
  };
  const bar = (
    <StatusBar barStyle={theme.dark ? 'light-content' : 'dark-content'} />
  );
  if (!screen) {
    return (
      <View testID="publik-gate-wait" style={[page, fixed.center]}>
        {bar}
        <ActivityIndicator color={theme.colors.textSecondary} />
        {children}
      </View>
    );
  }
  return (
    <View testID="publik-gate" style={page}>
      {bar}
      <View style={[fixed.center, fixed.grow, {gap: theme.spacing.xxxl}]}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            fixed.orb,
            {
              backgroundColor: theme.colors.accent,
              borderColor: theme.colors.accentSoft,
            },
          ]}
        />
        <View style={[fixed.center, {gap: theme.spacing.md}]}>
          <Text
            variant="largeTitle"
            align="center"
            accessibilityRole="header"
            style={fixed.title}>
            {screen.title}
          </Text>
          <Text color="textSecondary" align="center" style={fixed.body}>
            {screen.body}
          </Text>
        </View>
      </View>
      <View style={{gap: theme.spacing.md}}>
        {screen.note ? (
          <Text
            testID="publik-gate-note"
            variant="footnote"
            color="textSecondary"
            align="center">
            {screen.note}
          </Text>
        ) : null}
        {screen.buttons.map((b, index) => (
          <Button
            key={b.action}
            testID={`publik-${b.action}`}
            label={b.label}
            size="lg"
            fullWidth
            variant={index === 0 ? 'primary' : 'secondary'}
            onPress={() => onPress(b.action)}
          />
        ))}
      </View>
      {children}
    </View>
  );
}

const fixed = StyleSheet.create({
  center: {alignItems: 'center', justifyContent: 'center'},
  grow: {flex: 1},
  orb: {width: 56, height: 56, borderRadius: 28, borderWidth: 14},
  title: {fontSize: 34, lineHeight: 40, letterSpacing: -0.8},
  body: {maxWidth: 300, fontSize: 17, lineHeight: 25},
});
