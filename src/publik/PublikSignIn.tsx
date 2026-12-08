// PublikSignIn.tsx — Sign in with publik inside the app: publik's sign-in page in a full-screen web view. No browser opens.
// publik edition: AntiChat's top bar (Close in the app's type and colours); the web view settings are the module's.
import React, {useRef} from 'react';
import {Modal, StyleSheet, View} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {useUnistyles} from 'react-native-unistyles';
import {WebView} from 'react-native-webview';

import {PressableScale, Text} from '../antichat/ui/primitives';
import {isEmbedDoneUrl} from './publik';

/** onEnd("done"): the page loaded /embed/done. onEnd("closed"): the person tapped Close, or the Android back button. */
export function PublikSignIn({
  url,
  onEnd,
}: {
  url: string;
  onEnd: (result: 'done' | 'closed') => void;
}) {
  const {theme} = useUnistyles();
  const ended = useRef(false);
  const end = (result: 'done' | 'closed') => {
    if (!ended.current) {
      ended.current = true;
      onEnd(result);
    }
  };
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={() => end('closed')}>
      {/* The gate sits above the app's SafeAreaProvider: the modal brings its own. */}
      <SafeAreaProvider>
        <SafeAreaView
          testID="publik-sign-in"
          style={[fixed.grow, {backgroundColor: theme.colors.background}]}>
          <View
            style={[
              fixed.bar,
              {
                paddingHorizontal: theme.spacing.sm,
                borderBottomColor: theme.colors.border,
              },
            ]}>
            <PressableScale
              testID="publik-sign-in-close"
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => end('closed')}
              style={{padding: theme.spacing.md}}>
              <Text variant="calloutStrong" color="textPrimary">
                Close
              </Text>
            </PressableScale>
          </View>
          <WebView
            source={{uri: url}}
            incognito // a store in memory only: no cookie or session of publik stays on the phone
            sharedCookiesEnabled={false}
            setSupportMultipleWindows={false} // Android: a link that asks for a new window loads in this view, never in another app
            originWhitelist={['*']} // every URL goes to onShouldStartLoadWithRequest; the library opens a URL outside this list in another app
            onShouldStartLoadWithRequest={request =>
              request.url.startsWith('https://')
            } // https only; a refused URL goes nowhere
            onNavigationStateChange={nav => {
              if (!nav.loading && isEmbedDoneUrl(nav.url)) {
                end('done');
              }
            }}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const fixed = StyleSheet.create({
  grow: {flex: 1},
  bar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
