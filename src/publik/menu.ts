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

/** Cloud models listed in the menu; the rest are in Manage models. */
const MENU_CLOUD_MAX = 4;

/**
 * Pure: the menu with publik's cloud models (tests call it directly). Signed
 * in, outside a private chat, the menu lists the phone's model and a "publik
 * cloud" section; picking one there switches to it.
 */
export function withCloud(state: MenuState, cloud: PublikCloud): MenuState {
  const onSelect = (id: string) => {
    if (id === LOCAL) {
      cloud.deselect();
      return;
    }
    if (id.startsWith(CLOUD_PREFIX)) {
      cloud.select(id.slice(CLOUD_PREFIX.length));
      return;
    }
    if (id.startsWith(MODEL_PREFIX)) {
      cloud.deselect();
    }
    state.onSelect(id);
  };
  if (!cloud.key || cloud.isPrivate) {
    return {...state, onSelect};
  }
  const selected = cloud.active ? cloud.selected : null;
  const phone = state.items
    .filter(item => item.id.startsWith(MODEL_PREFIX))
    .map(item => (selected ? {...item, checked: false} : item));
  const rest = state.items.filter(
    item =>
      !item.id.startsWith(MODEL_PREFIX) && !(selected && item.id === THINK),
  );
  const listed = cloud.models.slice(0, MENU_CLOUD_MAX);
  if (selected && !listed.some(model => model.id === selected.id)) {
    listed.push(selected);
  }
  const items: MenuItem[] = [
    ...(phone.length > 0
      ? phone
      : [
          {
            id: LOCAL,
            title: 'On this phone',
            icon: 'phone' as const,
            checked: !selected,
          },
        ]),
    {
      id: 'publik',
      title: 'publik cloud',
      inline: true,
      children: listed.map(model => ({
        id: `${CLOUD_PREFIX}${model.id}`,
        title: model.name,
        subtitle: 'Runs in publik’s cloud',
        checked: selected?.id === model.id,
        disabled: cloud.isLocked(model.id),
      })),
    },
    ...rest,
  ];
  return {title: selected ? selected.name : state.title, items, onSelect};
}

/** The hook ModelMenu calls on its state. */
export function usePublikMenu(state: MenuState): MenuState {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(
    () =>
      reaction(
        () => [
          publikCloud.key,
          publikCloud.selectedId,
          publikCloud.active,
          publikCloud.models,
        ],
        refresh,
      ),
    [],
  );
  return withCloud(state, publikCloud);
}
