import React, { useId } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop, Text as SvgText, TSpan } from 'react-native-svg';
import { useColors } from '../../theme';

interface LogoProps {
  size?: number;
  showSymbol?: boolean;
  showText?: boolean;
  textColor?: string;
}

const FONT_FAMILY = Platform.select({
  web: 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  ios: 'System',
  default: 'sans-serif',
});

// Mesma geometria e proporção do símbolo usado no CifraWealth Web.
const BRAND_MARK_PATH =
  'M187 72 C150 48 105 62 85 96 C64 131 78 175 107 194 C140 215 174 204 198 180 C220 158 235 121 253 98 L282 143 C314 184 354 209 397 190 C433 172 459 143 445 108 C432 74 407 61 382 64 C339 63 310 107 282 143';

const BRAND_MARK_VIEW_BOX = '40 24 448 224';
const BRAND_MARK_COLOR = '#0050FF';
const BRAND_GRADIENT_START = '#2563EB';
const BRAND_GRADIENT_END = '#14B8A6';

export function Logo({ size = 40, showSymbol = true, showText = true, textColor }: LogoProps) {
  const colors = useColors();
  const labelColor = textColor ?? colors.text;
  const gradientId = `cifraWealthText${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Math.max(5, size * 0.16) }}>
      {showSymbol ? (
        <Svg
          width={Math.round(size * 1.6)}
          height={size}
          viewBox={BRAND_MARK_VIEW_BOX}
          fill="none"
          accessibilityLabel="Símbolo CifraWealth"
        >
          <Path
            d={BRAND_MARK_PATH}
            stroke={BRAND_MARK_COLOR}
            strokeWidth={36}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      ) : null}

      {showText ? (
        <Svg
          width={Math.round(size * 4.25)}
          height={size}
          viewBox="0 0 204 48"
          accessibilityLabel="CIFRA Wealth"
        >
          <Defs>
            <LinearGradient id={gradientId} x1="92" y1="0" x2="190" y2="0" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={BRAND_GRADIENT_START} />
              <Stop offset="1" stopColor={BRAND_GRADIENT_END} />
            </LinearGradient>
          </Defs>
          <SvgText
            x="0"
            y="33"
            fontSize="26"
            fontWeight="700"
            fontFamily={FONT_FAMILY}
          >
            <TSpan fill={labelColor}>CIFRA </TSpan>
            <TSpan fill={`url(#${gradientId})`}>Wealth</TSpan>
          </SvgText>
        </Svg>
      ) : null}
    </View>
  );
}
