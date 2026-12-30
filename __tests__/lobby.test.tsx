import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { Alert, ScrollView, Text, TouchableOpacity } from 'react-native';
import Lobby from '../SRC/screens/lobby';
import { VALID_PERSONALITIES } from '../SRC/constants';

const mockNavigate = jest.fn();
let mockAccess: readonly string[] = VALID_PERSONALITIES;
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../SRC/context/TokenContext', () => ({
  useToken: () => ({ accessiblePersonas: mockAccess, plan: 'free' }),
}));

test('swipes select the displayed companion, wrap at both ends and respect locks', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  let tree!: Renderer.ReactTestRenderer;
  try {
    await act(async () => { tree = Renderer.create(<Lobby />); });
    const swipe = (page: number) => {
      const scroll = tree.root.findAllByType(ScrollView).find(view => view.props.horizontal)!.props;
      act(() => scroll.onScroll({ nativeEvent: { contentOffset: { x: page * scroll.snapToInterval } } }));
    };
    const press = (label: string) => {
      const button = tree.root.findAllByType(TouchableOpacity).find(b =>
        b.findAllByType(Text).some(t => React.Children.toArray(t.props.children).join('') === label));
      act(() => button!.props.onPress());
    };
    press('Chat with Brother');
    const order = ['Stranger', 'Father', 'Mother', 'Brother', 'Sister', 'Best Friend', 'Mentor', 'Guide', 'Stranger', 'Father'];
    order.forEach((personality, page) => {
      swipe(page);
      press('Chat with ' + personality);
      expect(mockNavigate).toHaveBeenLastCalledWith('chat', expect.objectContaining({ personality }));
    });
    swipe(7);
    press('Spiritual · Change path');
    press('Humanity');
    press('Chat with Guide');
    expect(mockNavigate).toHaveBeenLastCalledWith('chat', { personality: 'Guide', religionSubType: 'humanity' });
    mockAccess = ['Brother', 'Sister'];
    mockNavigate.mockClear();
    swipe(1);
    press('Unlock Father');
    expect(alert).toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  } finally {
    act(() => tree?.unmount());
    alert.mockRestore();
  }
});
