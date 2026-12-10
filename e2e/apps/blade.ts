export default {
    port: 18000,
    chatPath: '/',
    signedInPaths: ['/'],
    login: { email: '#email', password: '#password', submit: 'button[type=submit]' },
    logout: ['[data-testid=user-menu] summary', '[data-test=logout-button]'],
    mutedTextClass: 'text-gray-500',
};
