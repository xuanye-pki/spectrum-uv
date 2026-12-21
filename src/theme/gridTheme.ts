import { useMemo } from 'react';
import { useTheme } from '@mui/material/styles';
import { themeQuartz } from 'ag-grid-community';
import { colors, radii, spacing, typography } from './designTokens';

export interface GridThemeOverrides {
  rowHeight?: number;
  headerHeight?: number;
  wrapperBorder?: boolean;
}

/**
 * Theme- and density-aware AG Grid Quartz adapter synced with Precision Scientific Workbench tokens.
 */
export function useWorkbenchGridTheme(overrides?: GridThemeOverrides) {
  const theme = useTheme();
  const mode = theme.palette.mode;
  const density = spacing.density[theme.formDensity ?? 'standard'];
  const color = colors[mode];

  return useMemo(
    () =>
      themeQuartz.withParams({
        accentColor: color.accent,
        backgroundColor: color.surface,
        foregroundColor: color.onSurface,
        borderColor: color.border,
        rowBorder: { color: 'var(--wb-rule-subtle)' },
        headerBackgroundColor: color.canvas,
        headerTextColor: color.onSurface,
        selectedRowBackgroundColor: color.accentSurface,
        rowHoverColor: mode === 'dark' ? 'rgba(255, 255, 255, 0.04)' : 'rgba(32, 36, 45, 0.03)',
        oddRowBackgroundColor: color.surface,
        fontFamily: typography.tableCell.fontFamily,
        fontSize: typography.tableCell.fontSize,
        headerFontSize: typography.labelSm.fontSize,
        headerFontWeight: typography.labelSm.fontWeight,
        headerHeight: overrides?.headerHeight ?? density.gridHeader,
        rowHeight: overrides?.rowHeight ?? density.gridRow,
        wrapperBorder: overrides?.wrapperBorder ?? true,
        wrapperBorderRadius: radii.none,
        cellHorizontalPaddingScale: 0.85,
      }),
    [color, density, mode, overrides?.headerHeight, overrides?.rowHeight]
  );
}
