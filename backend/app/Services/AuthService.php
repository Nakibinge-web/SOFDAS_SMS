<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AuthService
{
    /**
     * @return array{user: User, token: string, token_type: string}
     */
    public function login(string $email, string $password, string $deviceName = 'api-client'): array
    {
        $user = User::query()
            ->where('email', strtolower(trim($email)))
            ->first();

        if (! $user || ! Hash::check($password, $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        if (! $user->isActive()) {
            throw ValidationException::withMessages([
                'email' => ['Your account has been deactivated. Contact the school administrator.'],
            ]);
        }

        $user->forceFill(['last_login_at' => now()])->save();

        $token = $user->createToken($deviceName)->plainTextToken;

        $user->load(['roles.permissions', 'staff', 'teacher', 'student']);

        return [
            'user' => $user,
            'token' => $token,
            'token_type' => 'Bearer',
        ];
    }

    public function logout(User $user): void
    {
        $user->currentAccessToken()?->delete();
    }

    /**
     * Generates a password reset token stored securely (hashed) in password_reset_tokens.
     * In non-production environments the raw token can be inspected in logs for testing.
     */
    public function createPasswordResetToken(string $email): ?string
    {
        $normalized = strtolower(trim($email));
        $user = User::query()->where('email', $normalized)->first();

        if (! $user) {
            return null;
        }

        $plainToken = Str::random(64);

        DB::table('password_reset_tokens')->updateOrInsert(
            ['email' => $normalized],
            [
                'token' => Hash::make($plainToken),
                'created_at' => now(),
            ]
        );

        logger()->info('Password reset requested', [
            'email' => $normalized,
            'reset_url' => rtrim((string) env('FRONTEND_URL', 'http://localhost:5173'), '/')."/reset-password?token={$plainToken}&email=".urlencode($normalized),
        ]);

        return $plainToken;
    }

    public function resetPassword(string $email, string $token, string $newPassword): void
    {
        $normalized = strtolower(trim($email));
        $record = DB::table('password_reset_tokens')->where('email', $normalized)->first();

        if (! $record || ! Hash::check($token, $record->token)) {
            throw ValidationException::withMessages([
                'token' => ['This password reset token is invalid or has expired.'],
            ]);
        }

        if (now()->diffInMinutes($record->created_at) > 60) {
            DB::table('password_reset_tokens')->where('email', $normalized)->delete();
            throw ValidationException::withMessages([
                'token' => ['This password reset token has expired.'],
            ]);
        }

        $user = User::query()->where('email', $normalized)->firstOrFail();

        DB::transaction(function () use ($user, $newPassword, $normalized): void {
            $user->forceFill(['password' => Hash::make($newPassword)])->save();
            $user->tokens()->delete();
            DB::table('password_reset_tokens')->where('email', $normalized)->delete();
        });
    }

    public function updateProfile(User $user, array $data): User
    {
        $user->fill([
            'name' => $data['name'] ?? $user->name,
            'phone' => array_key_exists('phone', $data) ? $data['phone'] : $user->phone,
        ])->save();

        return $user->fresh(['roles.permissions']);
    }

    public function changePassword(User $user, string $currentPassword, string $newPassword): void
    {
        if (! Hash::check($currentPassword, $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['The current password is incorrect.'],
            ]);
        }

        $user->forceFill(['password' => Hash::make($newPassword)])->save();
    }
}
