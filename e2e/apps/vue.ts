export default {
    port: 18002,
    chatPath: '/dashboard',
    awayPath: '/settings/profile',
    signedInPaths: ['/', '/dashboard', '/settings/profile'],
    login: { email: '#email', password: '#password', submit: '[data-test=login-button]' },
    logout: ['[data-test=sidebar-menu-button]', '[data-test=logout-button]'],
    mutedTextClass: 'text-muted-foreground',
    ssr: true,
};
