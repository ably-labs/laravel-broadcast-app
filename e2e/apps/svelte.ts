export default {
    port: 18003,
    chatPath: '/dashboard',
    login: { email: '#email', password: '#password', submit: '[data-test=login-button]' },
    logout: ['[data-test=sidebar-menu-button]', '[data-test=logout-button]'],
    mutedTextClass: 'text-muted-foreground',
};
