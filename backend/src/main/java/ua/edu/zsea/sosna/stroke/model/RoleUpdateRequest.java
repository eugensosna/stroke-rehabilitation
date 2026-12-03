package ua.edu.zsea.sosna.stroke.model;

import jakarta.validation.constraints.NotNull;

/** Role assigned to the user by an administrator */
public record RoleUpdateRequest(@NotNull Roles role) {
}
