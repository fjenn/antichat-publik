// publik edition: the top-bar model menu with a chosen cloud model. Choosing
// happens in Manage models ("Cloud hosted"); the menu shows the cloud model in
// use and offers the way back to the phone's model.
import {useEffect, useReducer} from 'react';
import {reaction} from 'mobx';

import type {MenuItem} from '../antichat/ui/primitives';
import {publikCloud, type PublikCloud} from './cloud';

const CLOUD_PREFIX = 'publik:';
const LOCAL = 'publik:local';
const MODEL_PREFIX = 'model:';
const THINK = 'think';

interface MenuState {
  title: string;
  items: MenuItem[];
  onSelect: (id: string) => void;
}

/** Pure: the menu with the cloud model in use (tests call it directly). */
export function withCloud(state: MenuState, cloud: PublikCloud): MenuState {
  const onSelect = (id: string) => {
    if (id === LOCAL || id.startsWith(MODEL_PREFIX)) {
      cloud.deselect();
    }
    if (id.startsWith(CLOUD_PREFIX)) {
      return;
    }
    state.onSelect(id);
  };
  const selected = cloud.selected;
  if (!cloud.active || !selected) {
    return {...state, onSelect};
  }
  const local = state.items
    .filter(item => item.id.startsWith(MODEL_PREFIX))
    .map(item => ({...item, checked: false}));
  const rest = state.items.filter(
    item => !item.id.startsWith(MODEL_PREFIX) && item.id !== THINK,
  );
  const items: MenuItem[] = [
    ...(local.length > 0
      ? local
      : [{id: LOCAL, title: 'On this phone', icon: 'phone' as const}]),
    {
      id: 'publik',
      title: 'publik cloud',
      inline: true,
      children: [
        {
          id: `${CLOUD_PREFIX}${selected.id}`,
          title: selected.name,
          subtitle: 'Runs in publik’s cloud',
          checked: true,
        },
      ],
    },
    ...rest,
  ];
  return {title: selected.name, items, onSelect};
}

/** The hook ModelMenu calls on its state. */
export function usePublikMenu(state: MenuState): MenuState {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(
    () =>
      reaction(
        () => [publikCloud.selectedId, publikCloud.active, publikCloud.models],
        refresh,
      ),
    [],
  );
  return withCloud(state, publikCloud);
}
