package ua.edu.zsea.sosna.stroke.service;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import org.springframework.web.server.ResponseStatusException;

import lombok.AllArgsConstructor;
import ua.edu.zsea.sosna.stroke.domain.User;
import ua.edu.zsea.sosna.stroke.model.AdminUser;
import ua.edu.zsea.sosna.stroke.model.AdminUserRequest;
import ua.edu.zsea.sosna.stroke.model.Roles;
import ua.edu.zsea.sosna.stroke.model.UserDTO;
import ua.edu.zsea.sosna.stroke.repos.TherapistInvitationRepository;
import ua.edu.zsea.sosna.stroke.repos.TherapistPatientRepository;
import ua.edu.zsea.sosna.stroke.repos.UserRepository;
import ua.edu.zsea.sosna.stroke.repos.accessTokenRepository;
import ua.edu.zsea.sosna.stroke.service.privacy.AccountErasureService;
import ua.edu.zsea.sosna.stroke.util.CustomCollectors;
import ua.edu.zsea.sosna.stroke.util.Messages;
import ua.edu.zsea.sosna.stroke.util.NotFoundException;
import ua.edu.zsea.sosna.stroke.util.Passwords;

@Service
@Transactional(rollbackFor = Exception.class)
@AllArgsConstructor
public class UserServiceImpl implements UserEntityService {

	private final UserRepository userRepository;

	private final ApplicationEventPublisher publisher;
	private final PasswordEncoder passwordEncoder;
	private final AccountErasureService erasureService;
	private final TherapistPatientRepository therapistPatientRepository;
	private final TherapistInvitationRepository invitationRepository;
	private final accessTokenRepository tokenRepository;

	@Override
	public List<AdminUser> findAll() {
		return userRepository.findAll(Sort.by("id")).stream().filter(u -> u.getAnonymizedAt() == null)
				.map(AdminUser::from).toList();
	}

	@Override
	public UserDTO get(final Long id) {
		return userRepository.findById(id).map(user -> mapToDTO(user, new UserDTO()))
				.orElseThrow(NotFoundException::new);
	}

	@Override
	public AdminUser create(final AdminUserRequest request) {
		final String email = request.email().trim();
		if (userRepository.existsByEmail(email)) {
			throw new ResponseStatusException(HttpStatus.CONFLICT, Messages.get("error.auth.emailExists"));
		}
		final User user = new User();
		user.setFullName(request.fullName().trim());
		user.setEmail(email);
		user.setPassword(Passwords.encode(passwordEncoder, request.password()));
		user.setRole(request.role());
		return AdminUser.from(userRepository.save(user));
	}

	@Override
	public void update(final Long id, final UserDTO userDTO) {
		final User user = userRepository.findById(id).orElseThrow(NotFoundException::new);
		mapToEntity(userDTO, user);
		userRepository.save(user);
	}
	
	

	@Override
	public void setRole(final String adminEmail, final Long id, final Roles role) {
		final User user = get(id.longValue());
		if (user.getEmail().equals(adminEmail)) {
			// otherwise the last administrator could lock everybody out
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.user.ownRole"));
		}
		if (user.getRole() == Roles.SPECIALIST && role != Roles.SPECIALIST) {
			// the former specialist must not regain access if the role is returned later
			therapistPatientRepository.deleteAllOfTherapist(id);
			invitationRepository.deleteAllOfTherapist(id);
		}
		user.setRole(role);
		userRepository.save(user);
	}

	@Override
	public void setPassword(final String adminEmail, final Long id, final String newPassword) {
		final User user = userRepository.findById(id).filter(u -> u.getAnonymizedAt() == null)
				.orElseThrow(() -> new NotFoundException(Messages.get("error.notFound.user")));
		if (user.getEmail().equals(adminEmail)) {
			// one's own password is changed in the profile, where the current one is asked for
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.user.ownPassword"));
		}
		user.setPassword(Passwords.encode(passwordEncoder, newPassword));
		user.setPasswordSet(true);
		userRepository.save(user);
		tokenRepository.hardDeleteByUserId(id);
	}

	@Override
	public void delete(final Long id) {
		userRepository.findById(id).orElseThrow(NotFoundException::new);
		// cascading deletion of all related data (GDPR, right to erasure)
		erasureService.delete(id);
	}

	private UserDTO mapToDTO(final User user, final UserDTO userDTO) {
		userDTO.setId(user.getId());
//        userDTO.setUuid(user.getUuid());
		userDTO.setName(user.getName());
		userDTO.setEmail(user.getEmail());
//        userDTO.setFirstName(user.getFirstName());
//        userDTO.setLastName(user.getLastName());
//        userDTO.setResetToken(user.getResetToken());
		userDTO.setResetStart(user.getResetStart());
//        userDTO.setTags(user.getTags().stream()
//                .map(tag -> tag.getId())
//                .toList());
		userDTO.setRoles(user.getRole() == null ? null : user.getRole().toString());
		return userDTO;
	}

	private User mapToEntity(final UserDTO userDTO, final User user) {
		user.setName(userDTO.getName());
		user.setEmail(userDTO.getEmail());
		user.setPassword(userDTO.getPassword() == null ? null : passwordEncoder.encode(userDTO.getPassword()));
//        user.setFirstName(userDTO.getFirstName());
//        user.setLastName(userDTO.getLastName());
//        user.setResetToken(userDTO.getResetToken());
		user.setResetStart(userDTO.getResetStart());

		Roles roleEnum = userDTO.getRoles() == null ? Roles.PATIENT : Roles.valueOf(userDTO.getRoles());
		user.setRole(roleEnum);
		return user;
	}

	
	@Override
	public boolean nameExists(final String name) {
		return userRepository.existsByNameIgnoreCase(name);
	}

	@Override
	public boolean emailExists(final String email) {
		return userRepository.existsByEmail(email);
	}

	@Override
	public Map<Long, Long> getUserValues() {
		return userRepository.findAll(Sort.by("id")).stream()
				.collect(CustomCollectors.toSortedMap(User::getId, User::getId));
	}
	
@Override
	public User get(long userId) {
		// TODO Auto-generated method stub
		return userRepository.findById(userId)
				.orElseThrow(() -> new NotFoundException(Messages.get("error.notFound.user")));
	}

@Override
public User findByEmail(String email) {
	// TODO Auto-generated method stub
	return userRepository.findByEmail(email).orElseThrow(()-> new NotFoundException(Messages.get("error.notFound.user")));
}

@Override
public User findByName(String name) {
	// TODO Auto-generated method stub
	return userRepository.findByName(name).orElseThrow(()-> new NotFoundException(Messages.get("error.notFound.user")));
}

}
