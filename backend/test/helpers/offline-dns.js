const { Resolver } = require('dns').promises;

Resolver.prototype.resolve4 = async function resolve4() {
    throw Object.assign(new Error('no DNS in tests'), { code: 'ENOTFOUND' });
};
