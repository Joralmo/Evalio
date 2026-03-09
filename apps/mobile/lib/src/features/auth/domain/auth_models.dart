class AuthOrganization {
  const AuthOrganization({
    required this.id,
    required this.name,
    required this.slug,
  });

  factory AuthOrganization.fromJson(Map<String, dynamic> json) {
    return AuthOrganization(
      id: json['id'] as String? ?? '',
      name: json['name'] as String? ?? '',
      slug: json['slug'] as String? ?? '',
    );
  }

  final String id;
  final String name;
  final String slug;
}

class AuthUser {
  const AuthUser({
    required this.id,
    required this.email,
    required this.fullName,
    required this.role,
    required this.isActive,
    required this.organizationId,
    required this.organization,
  });

  factory AuthUser.fromJson(Map<String, dynamic> json) {
    return AuthUser(
      id: json['id'] as String? ?? '',
      email: json['email'] as String? ?? '',
      fullName: json['fullName'] as String? ?? '',
      role: json['role'] as String? ?? '',
      isActive: json['isActive'] as bool? ?? false,
      organizationId: json['organizationId'] as String? ?? '',
      organization: AuthOrganization.fromJson(
        (json['organization'] as Map<String, dynamic>?) ??
            const <String, dynamic>{},
      ),
    );
  }

  final String id;
  final String email;
  final String fullName;
  final String role;
  final bool isActive;
  final String organizationId;
  final AuthOrganization organization;
}

class AuthSession {
  const AuthSession({required this.token, required this.user});

  final String token;
  final AuthUser user;
}
