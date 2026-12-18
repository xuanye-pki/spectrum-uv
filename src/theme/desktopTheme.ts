import { buttonClasses } from '@mui/material/Button';
import { buttonBaseClasses } from '@mui/material/ButtonBase';
import { inputLabelClasses } from '@mui/material/InputLabel';
import { outlinedInputClasses } from '@mui/material/OutlinedInput';
import { createTheme } from '@mui/material/styles';
import { colors, motion, radii, spacing, typography, type DensityMode, type ThemeMode } from './designTokens';

declare module '@mui/material/styles' {
  interface Theme {
    formDensity: DensityMode;
  }

  interface ThemeOptions {
    formDensity?: DensityMode;
  }
}

const surfaceDuration = {
  enter: motion.surfaceEnter.duration,
  exit: motion.surfaceExit.duration,
};
const enabledButton = `&:not(.${buttonClasses.disabled})`;

/**
 * Precision Scientific Workbench theme adapter derived from flow-pilot DESIGN.md.
 * Supports Light (default) & Dark modes and Standard / Compact densities independently.
 */
export function createWorkbenchTheme(mode: ThemeMode = 'light', density: DensityMode = 'standard') {
  const color = colors[mode];
  const sizes = spacing.density[density];
  const inputTypography = density === 'compact' ? typography.bodySm : typography.bodyMd;

  return createTheme({
    formDensity: density,
    palette: {
      mode,
      primary: {
        main: color.accent,
        dark: color.accentHover,
        contrastText: color.onAccent,
      },
      secondary: {
        main: color.textSecondary,
      },
      background: {
        default: color.canvas,
        paper: color.surface,
      },
      text: {
        primary: color.onSurface,
        secondary: color.textSecondary,
      },
      divider: color.border,
      action: {
        selected: color.accentSurface,
        hover: mode === 'dark' ? 'rgba(255, 255, 255, 0.06)' : 'rgba(32, 36, 45, 0.04)',
      },
      info: { main: color.status.information },
      success: { main: color.status.positive },
      warning: { main: color.status.caution },
      error: { main: color.status.negative },
    },
    shape: {
      borderRadius: radii.sm,
    },
    spacing: spacing.sm,
    typography: {
      fontFamily: typography.fontFamily,
      fontSize: 13,
      h1: typography.workspaceHeading,
      h2: typography.sectionHeading,
      h3: typography.panelHeading,
      h6: typography.sectionHeading,
      subtitle1: typography.panelHeading,
      subtitle2: { ...typography.labelMd, fontWeight: 600 },
      body1: typography.bodyMd,
      body2: typography.bodySm,
      caption: typography.labelSm,
      button: { ...typography.labelMd, textTransform: 'none' },
    },
    transitions: {
      duration: {
        shortest: motion.stateChange.duration,
        enteringScreen: surfaceDuration.enter,
        leavingScreen: surfaceDuration.exit,
      },
      easing: {
        easeInOut: motion.stateChange.timingFunction,
        easeOut: motion.surfaceEnter.timingFunction,
        easeIn: motion.surfaceExit.timingFunction,
      },
    },
    components: {
      MuiButtonBase: {
        styleOverrides: {
          root: {
            [`&.${buttonBaseClasses.focusVisible}`]: {
              outline: `${spacing.focusRing}px solid ${color.focus}`,
              outlineOffset: spacing.focusOffset,
            },
          },
        },
      },
      MuiButton: {
        defaultProps: {
          disableElevation: true,
          size: 'small',
        },
        styleOverrides: {
          sizeSmall: {
            minHeight: sizes.control,
            paddingInline: spacing.md,
          },
          root: ({ theme }) => ({
            borderRadius: radii.sm,
            transition: theme.transitions.create(['background-color', 'border-color', 'color'], {
              duration: motion.stateChange.duration,
              delay: motion.stateChange.delay,
              easing: motion.stateChange.timingFunction,
            }),
            '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            variants: [
              {
                props: { color: 'primary', variant: 'contained' },
                style: {
                  [enabledButton]: {
                    '@media (hover: hover)': { '&:hover': { backgroundColor: color.accentHover } },
                    '&:active': { backgroundColor: color.accentPressed },
                  },
                },
              },
              {
                props: { color: 'primary', variant: 'outlined' },
                style: {
                  [enabledButton]: {
                    color: color.onSurface,
                    backgroundColor: color.surface,
                    borderColor: color.borderStrong,
                    '@media (hover: hover)': { '&:hover': { backgroundColor: color.surfaceSubtle } },
                  },
                },
              },
              {
                props: { color: 'inherit', variant: 'outlined' },
                style: {
                  [enabledButton]: {
                    color: color.onSurface,
                    backgroundColor: color.surface,
                    borderColor: color.borderStrong,
                    '@media (hover: hover)': { '&:hover': { backgroundColor: color.surfaceSubtle } },
                  },
                },
              },
            ],
          }),
        },
      },
      MuiIconButton: {
        defaultProps: {
          size: 'small',
        },
        styleOverrides: {
          root: {
            borderRadius: radii.sm,
          },
        },
      },
      MuiTextField: {
        defaultProps: {
          size: 'small',
          variant: 'outlined',
        },
      },
      MuiInputLabel: {
        styleOverrides: {
          root: {
            ...typography.labelSm,
            [`&.${inputLabelClasses.outlined}.${inputLabelClasses.sizeSmall}:not(.${inputLabelClasses.shrink}):has(+ .${outlinedInputClasses.root} > input)`]:
              {
                top: sizes.control / 2,
                transform: 'translate(14px, -50%)',
              },
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: radii.sm,
            backgroundColor: color.surface,
            [`&:not(.${outlinedInputClasses.error}, .${outlinedInputClasses.disabled}, .${outlinedInputClasses.focused}) .${outlinedInputClasses.notchedOutline}`]:
              {
                borderColor: color.borderStrong,
              },
            [`&:has(> input[readonly])`]: {
              backgroundColor: color.surfaceSubtle,
            },
          },
          sizeSmall: {
            ...inputTypography,
            [`& > input.${outlinedInputClasses.input}`]: {
              boxSizing: 'border-box',
              height: sizes.control,
              paddingBlock: 0,
              paddingInline: `${spacing.sm}px`,
            },
            '& .MuiOutlinedInput-inputMultiline': {
              height: 'auto',
              paddingBlock: 4,
            },
          },
        },
      },
      MuiSelect: {
        defaultProps: {
          size: 'small',
        },
        styleOverrides: {
          select: {
            ...inputTypography,
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            minHeight: `${sizes.control}px !important`,
            paddingTop: 0,
            paddingBottom: 0,
            paddingLeft: `${spacing.sm}px`,
            paddingRight: '28px !important',
          },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            ...typography.labelSm,
            textTransform: 'none',
            minHeight: sizes.control,
            paddingBlock: 0,
            borderColor: color.borderStrong,
            color: color.onSurface,
            borderRadius: radii.sm,
            '&.Mui-selected': {
              backgroundColor: color.accentSurface,
              color: color.accent,
              borderColor: color.accentBorder,
              '&:hover': {
                backgroundColor: color.accentSurface,
              },
            },
          },
        },
      },
      MuiCheckbox: {
        defaultProps: { size: 'small' },
        styleOverrides: { root: { padding: 4 } },
      },
      MuiRadio: {
        defaultProps: { size: 'small' },
        styleOverrides: { root: { padding: 4 } },
      },
      MuiSwitch: {
        defaultProps: { size: 'small' },
      },
      MuiChip: {
        defaultProps: { size: 'small' },
        styleOverrides: {
          root: {
            ...typography.labelSm,
            height: 22,
            borderRadius: radii.sm,
          },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            ...typography.labelSm,
            textTransform: 'none',
            borderRadius: radii.none,
            minHeight: spacing.shell.muiTabMin,
          },
        },
      },
      MuiTabs: {
        styleOverrides: {
          root: {
            minHeight: spacing.shell.muiTabMin,
          },
        },
      },
      MuiPaper: {
        defaultProps: {
          elevation: 0,
        },
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            borderRadius: radii.panel,
          },
        },
      },
      MuiMenu: {
        defaultProps: {
          transitionDuration: surfaceDuration,
        },
        styleOverrides: {
          paper: {
            borderRadius: radii.menu,
            border: `1px solid ${color.border}`,
          },
          list: {
            padding: spacing.xs,
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: {
            ...typography.labelMd,
            minHeight: sizes.menuItem,
            borderRadius: radii.sm,
          },
        },
      },
      MuiDialog: {
        defaultProps: {
          transitionDuration: surfaceDuration,
        },
        styleOverrides: {
          paper: {
            borderRadius: radii.dialog,
            border: `1px solid ${color.borderStrong}`,
          },
        },
      },
      MuiDialogTitle: {
        styleOverrides: {
          root: {
            ...typography.sectionHeading,
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: {
            ...typography.labelSm,
            backgroundColor: color.canvas,
            color: color.onSurface,
            borderBottomColor: color.border,
          },
          body: {
            ...typography.tableCell,
            borderBottomColor: color.border,
          },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: radii.panel,
            ...typography.bodySm,
          },
        },
      },
      MuiTooltip: {
        defaultProps: {
          arrow: true,
          enterDelay: 300,
        },
      },
    },
  });
}

export const desktopTheme = createWorkbenchTheme('light', 'standard');
