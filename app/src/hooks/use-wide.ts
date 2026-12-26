import { useWindowDimensions } from 'react-native';

/** Whether there's room for two columns. A phone on its side is wide enough but too short. */
export function useWide() {
  const { width, height } = useWindowDimensions();
  return width >= 900 && height >= 560;
}
