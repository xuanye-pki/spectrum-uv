import { createTheme } from '@mui/material/styles';

/**
 * Compact desktop theme preserving UV-Touch brand identity (#4600B9)
 * while replacing 48px touch heights with crisp 32px desktop ergonomics.
 */
export const desktopTheme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#4600B9',
      light: '#6D28D9',
      dark: '#32008A',
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: '#5B647A',
    },
    background: {
      default: '#F6F7FB',
      paper: '#FFFFFF',
    },
    divider: '#E2E5EE',
    text: {
      primary: '#18181B',
      secondary: '#52525B',
    },
    success: {
      main: '#15803D',
    },
    warning: {
      main: '#B45309',
    },
    error: {
      main: '#DC2626',
    },
  },
  typography: {
    fontFamily: `'Noto Sans SC', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`,
    fontSize: 13,
    h6: { fontSize: '0.95rem', fontWeight: 600 },
    subtitle1: { fontSize: '0.875rem', fontWeight: 600 },
    subtitle2: { fontSize: '0.8125rem', fontWeight: 600 },
    body1: { fontSize: '0.8125rem' },
    body2: { fontSize: '0.75rem' },
    button: { textTransform: 'none', fontWeight: 500, fontSize: '0.78rem' },
  },
  shape: {
    borderRadius: 6,
  },
  components: {
    MuiButton: {
      defaultProps: {
        size: 'small',
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          minHeight: 30,
          paddingInline: 11,
        },
        sizeSmall: {
          height: 30,
          fontSize: 12.5,
        },
      },
    },
    MuiIconButton: {
      defaultProps: {
        size: 'small',
      },
      styleOverrides: {
        root: {
          borderRadius: 6,
        },
      },
    },
    MuiTextField: {
      defaultProps: {
        size: 'small',
        variant: 'outlined',
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: '#FFFFFF',
          fontSize: 13,
          '& .MuiOutlinedInput-input': {
            padding: '5px 10px',
            height: 22,
          },
          '& .MuiOutlinedInput-inputMultiline': {
            height: 'auto',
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
          paddingTop: 5,
          paddingBottom: 5,
          minHeight: '22px !important',
          fontSize: 13,
        },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: {
          minHeight: 32,
          fontSize: 13,
        },
      },
    },
    MuiCheckbox: {
      defaultProps: {
        size: 'small',
      },
      styleOverrides: {
        root: {
          padding: 4,
        },
      },
    },
    MuiRadio: {
      defaultProps: {
        size: 'small',
      },
      styleOverrides: {
        root: {
          padding: 4,
        },
      },
    },
    MuiSwitch: {
      defaultProps: {
        size: 'small',
      },
    },
    MuiChip: {
      defaultProps: {
        size: 'small',
      },
      styleOverrides: {
        root: {
          height: 22,
          fontSize: 12,
        },
      },
    },
    MuiPaper: {
      defaultProps: {
        elevation: 0,
      },
    },
    MuiTooltip: {
      defaultProps: {
        arrow: true,
        enterDelay: 350,
      },
    },
  },
});
