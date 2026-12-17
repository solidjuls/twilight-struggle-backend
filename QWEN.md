# Project Conventions

## Role constants

Always use `USER_ROLES` from `src/auth/decorators/auth.decorators.ts` for role comparisons. Never use literal numbers.

```typescript
import { USER_ROLES } from './auth/decorators/auth.decorators';

// ✅ Correct
if (user.role !== USER_ROLES.SUPERADMIN) { ... }
if (user.role === USER_ROLES.TOURNAMENT_ADMIN) { ... }

// ❌ Wrong
if (user.role !== 1) { ... }
if (user.role === 2) { ... }
```

Values:
- `USER_ROLES.SUPERADMIN` = 1
- `USER_ROLES.TOURNAMENT_ADMIN` = 2
- `USER_ROLES.PLAYER` = 3
