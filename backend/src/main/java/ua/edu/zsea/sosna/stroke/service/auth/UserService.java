package ua.edu.zsea.sosna.stroke.service.auth;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;

import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import lombok.AllArgsConstructor;
import ua.edu.zsea.sosna.stroke.config.PrivacyProperties;
import ua.edu.zsea.sosna.stroke.domain.AccessToken;
import ua.edu.zsea.sosna.stroke.domain.User;
import ua.edu.zsea.sosna.stroke.model.AuthProvider;
import ua.edu.zsea.sosna.stroke.model.Roles;
import ua.edu.zsea.sosna.stroke.model.auth.AuthResponse;
import ua.edu.zsea.sosna.stroke.model.auth.PasswordChangeRequest;
import ua.edu.zsea.sosna.stroke.model.auth.UserApiRegisterRequest;
import ua.edu.zsea.sosna.stroke.model.auth.UserLoginRequest;
import ua.edu.zsea.sosna.stroke.model.auth.UserNewInitial;
import ua.edu.zsea.sosna.stroke.repos.accessTokenRepository;
import ua.edu.zsea.sosna.stroke.repos.UserRepository;
import ua.edu.zsea.sosna.stroke.util.CustomCollectors;
import ua.edu.zsea.sosna.stroke.util.Messages;
import ua.edu.zsea.sosna.stroke.util.NotFoundException;
import ua.edu.zsea.sosna.stroke.util.Passwords;
import ua.edu.zsea.sosna.stroke.util.TokenHasher;
import ua.edu.zsea.sosna.stroke.service.privacy.ConsentGuard;

@Service
// @NoArgsConstructor
@AllArgsConstructor
public class UserService {

	private final UserRepository userRepository;
	private final AuthenticationManager authenticationManager;
	private final PasswordEncoder passwordEncoder;
	private final accessTokenRepository accessTokenRepository;
	private final jwtService jwtService;
	private final UserDetailsService userDetailsService;
	private final GoogleTokenVerifier googleTokenVerifier;
	private final PrivacyProperties privacyProperties;

	/*
	 * public UserService(final UserRepository userRepository) { this.userRepository
	 * = userRepository; }
	 */
	public Map<Long, Long> getUserValues() {
		return userRepository.findAll(Sort.by(Sort.Order.asc("id"))).stream()
				.collect(CustomCollectors.toSortedMap(u -> u.getId(), u -> u.getId()));
	}

	@Transactional
	public AuthResponse login(UserLoginRequest loginUser) {

		var userDb = userRepository.findByEmail(loginUser.email())
				.orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));

		try {
			authenticationManager
					.authenticate(new UsernamePasswordAuthenticationToken(loginUser.email(), loginUser.password()));
		} catch (final BadCredentialsException ex) {
			throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
		}
		userDb.setLastLoginAt(OffsetDateTime.now());
		return buildAuthResponse(userDb, userDb.getEmail(), userDb.getRole().name(), false);
	}

	/**
	 * Google sign-in: verify the ID token, find the user by email or
	 * create a new one (with a random password that cannot be used to sign in).
	 */
	@Transactional
	public AuthResponse loginWithGoogle(String credential) {
		return loginWithGoogle(credential, false);
	}

	/**
	 * @param acceptPrivacy explicit consent to the Privacy Policy; without it no new account is created (428
	 *                      {@value ConsentGuard#PRIVACY_CONSENT_REQUIRED})
	 */
	@Transactional
	public AuthResponse loginWithGoogle(String credential, boolean acceptPrivacy) {
		var googleUser = googleTokenVerifier.verify(credential);
		var existing = userRepository.findByEmail(googleUser.email());
		if (existing.isPresent()) {
			var userDb = existing.get();
			userDb.setLastLoginAt(OffsetDateTime.now());
			return buildAuthResponse(userDb, userDb.getEmail(), userDb.getRole().name(), false);
		}
		if (!acceptPrivacy) {
			throw new ResponseStatusException(HttpStatus.PRECONDITION_REQUIRED, ConsentGuard.PRIVACY_CONSENT_REQUIRED);
		}
		var newItem = UserNewInitial.builder().email(googleUser.email()).fullname(googleUser.fullName())
				.password(UUID.randomUUID().toString() + UUID.randomUUID()).role(Roles.PATIENT.name()).build();
		return register(newItem, AuthProvider.GOOGLE, true);
	}

	public AuthResponse register(UserNewInitial user) {
		return register(user, AuthProvider.LOCAL, false);
	}

	public AuthResponse register(UserNewInitial user, AuthProvider provider, boolean privacyAccepted) {

		var newItem = new User();
		newItem.setEmail(user.email());
		newItem.setFullName(user.fullname());
		newItem.setPassword(Passwords.encode(passwordEncoder, user.password()));
		newItem.setRole(Roles.valueOf(user.role()));
		newItem.setAuthProvider(provider);
		newItem.setPasswordSet(provider != AuthProvider.GOOGLE);
		var now = OffsetDateTime.now();
		if (privacyAccepted) {
			newItem.setPrivacyAcceptedAt(now);
			newItem.setPrivacyPolicyVersion(privacyProperties.getPolicyVersion());
		}
		newItem.setLastLoginAt(now);
		var savedUser = userRepository.save(newItem);
		return buildAuthResponse(savedUser, user.email(), user.role(), true);

	}

	@Transactional
	public AuthResponse register(UserApiRegisterRequest user) {
		if (userRepository.existsByEmail(user.email())) {
			throw new ResponseStatusException(HttpStatus.CONFLICT, Messages.get("error.auth.emailExists"));
		}
		var newItem = UserNewInitial.builder().email(user.email()).fullname(user.fullname()).password(user.password())
				.role(Roles.PATIENT.name()).build();
		return register(newItem, AuthProvider.LOCAL, Boolean.TRUE.equals(user.acceptPrivacy()));

	}

	/**
	 * Change of the user's own password; a Google account without a password creates its first one, and then both ways
	 * of signing in work. All refresh tokens are revoked, so the other devices have to sign in again;
	 * the current session goes on with the returned tokens.
	 */
	@Transactional
	public AuthResponse changePassword(String email, PasswordChangeRequest request) {
		var user = userRepository.findByEmail(email)
				.orElseThrow(() -> new NotFoundException(Messages.get("error.notFound.user")));
		if (user.isPasswordSet() && (request.currentPassword() == null
				|| !passwordEncoder.matches(request.currentPassword(), user.getPassword()))) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, Messages.get("error.password.wrongCurrent"));
		}
		user.setPassword(Passwords.encode(passwordEncoder, request.newPassword()));
		user.setPasswordSet(true);
		accessTokenRepository.hardDeleteByUserId(user.getId());
		var role = user.getRole() == null ? Roles.PATIENT : user.getRole();
		return buildAuthResponse(user, user.getEmail(), role.name(), false);
	}

	public AuthResponse buildAuthResponse(User user, String email, String role, boolean isNewUser) {
		// Create custom UserDetails for JWT generation
		org.springframework.security.core.userdetails.User userDetails = new org.springframework.security.core.userdetails.User(
				email, "",
				java.util.List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority(role)));

		String accessToken = jwtService.generateAccessToken(userDetails);
		String refreshToken = jwtService.generateRefreshToken(userDetails);
		Long expiresIn = jwtService.getAccessTokenExpiration();

		// Only the refresh token hash is stored in the DB; the access token is not stored (privacy by design)
		AccessToken rt = AccessToken.builder().user(user).refreshToken(TokenHasher.sha256(refreshToken))
				.dateCreated(OffsetDateTime.now()).endTime(OffsetDateTime.now().plusDays(30)).build();

		accessTokenRepository.save(rt);

		// AuthResponse.builder().accessToken(accessToken).
		return AuthResponse.builder().accessToken(accessToken).refreshToken(refreshToken).expiresIn(expiresIn / 1000) // seconds
				.build();
	}

	@Transactional
	public AuthResponse refreshToken(String refreshToken) {
		var token = accessTokenRepository.findByRefreshToken(TokenHasher.sha256(refreshToken))
				.orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));

		if (token.getEndTime().isBefore(OffsetDateTime.now()) || token.getUser() == null) {
			throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, Messages.get("error.auth.refreshExpired"));
		}

		var user = token.getUser();
		// rotation: the used refresh token is revoked
		accessTokenRepository.delete(token);
		return buildAuthResponse(user, user.getEmail(), user.getRole().name(), false);
	}

}
