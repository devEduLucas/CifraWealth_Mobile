import React, {
  Animated,
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { darkColors, lightColors, ThemeColors } from './colors';
import { makeTypography } from './typography';
import { storage } from '../services/storage';

export type ThemeName = 'light' | 'dark';

interface ThemeContextData {
  name: ThemeName;
  colors: ThemeColors;
  setTheme: (name: ThemeName) => void;
  toggleTheme: () => void;
}

// Tema único do app inteiro (login, cadastro e telas internas). Padrão: claro.
const ThemeContext = createContext<ThemeContextData>({
  name: 'light',
  colors: lightColors,
  setTheme: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [name, setName] = useState<ThemeName>('light');
  const [transitionColor, setTransitionColor] = useState<string | null>(null);
  const transitionOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let active = true;
    storage.getTheme().then((saved) => {
      // A leitura inicial restaura a preferência sem animar a abertura do app.
      if (active && saved) setName(saved);
    });
    return () => {
      active = false;
    };
  }, []);

  const transitionToTheme = useCallback((next: ThemeName) => {
    if (next === name) return;

    // Uma camada com a cor anterior se dissolve sobre o novo tema. A animação
    // usa a thread nativa para continuar fluida mesmo durante o rerender da tela.
    transitionOpacity.stopAnimation();
    transitionOpacity.setValue(0.72);
    setTransitionColor(name === 'light' ? lightColors.background : darkColors.background);
    setName(next);
    void storage.setTheme(next);
  }, [name, transitionOpacity]);

  useEffect(() => {
    if (!transitionColor) return;

    const animation = Animated.timing(transitionOpacity, {
      toValue: 0,
      duration: 240,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) setTransitionColor(null);
    });

    return () => animation.stop();
  }, [transitionColor, transitionOpacity]);

  const setTheme = useCallback((next: ThemeName) => {
    transitionToTheme(next);
  }, [transitionToTheme]);

  const toggleTheme = useCallback(() => {
    transitionToTheme(name === 'light' ? 'dark' : 'light');
  }, [name, transitionToTheme]);

  const value = useMemo(
    () => ({ name, colors: name === 'light' ? lightColors : darkColors, setTheme, toggleTheme }),
    [name, setTheme, toggleTheme]
  );

  return (
    <ThemeContext.Provider value={value}>
      <View style={styles.root}>
        {children}
        {transitionColor ? (
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFillObject,
              styles.transitionCover,
              { backgroundColor: transitionColor, opacity: transitionOpacity },
            ]}
          />
        ) : null}
      </View>
    </ThemeContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  transitionCover: {
    zIndex: 10000,
    elevation: 10000,
  },
});

export function useTheme() {
  return useContext(ThemeContext);
}

export function useColors() {
  return useContext(ThemeContext).colors;
}

export function useTypography() {
  const { colors } = useContext(ThemeContext);
  return useMemo(() => makeTypography(colors), [colors]);
}
