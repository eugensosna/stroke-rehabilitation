package ua.edu.zsea.sosna.stroke.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import jakarta.validation.constraints.NotNull;

import java.time.OffsetDateTime;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;
import ua.edu.zsea.sosna.stroke.model.AuthProvider;
import ua.edu.zsea.sosna.stroke.model.Roles;


@Entity
@Table(name = "Users")
@EntityListeners(AuditingEntityListener.class)
@Getter
@Setter
//@RequiredArgsConstructor(staticName = "of")
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @Column(nullable = false, updatable = false)
    @SequenceGenerator(
            name = "primary_sequence",
            sequenceName = "primary_sequence",
            allocationSize = 1,
            initialValue = 10000
    )
    @GeneratedValue(
            strategy = GenerationType.SEQUENCE,
            generator = "primary_sequence"
    )
    private Long id;

    @Column(columnDefinition = "text")
    private String name;

    @NotNull
    @Column
    private String email;

    @NotNull
    @Column(columnDefinition = "text")
    private String password;

    @NotNull
    @Column(columnDefinition = "text")
    private String fullName;

    /** Short bio */
    @Column(length = 300)
    private String bio;

    /** Avatar: "preset:{id}" or a data URL of a downscaled image */
    @Column(columnDefinition = "text")
    private String avatar;

    @Column
    private String resetUuid;

    @Column
    private OffsetDateTime resetStart;

    @Column
    @Enumerated(EnumType.STRING)
    private Roles role;

    @NotNull
    @Column(nullable = false, length = 16)
    @Enumerated(EnumType.STRING)
    @Builder.Default
    private AuthProvider authProvider = AuthProvider.LOCAL;

    /** false — registered through Google and has not created a password yet (the stored one is random) */
    @Column(nullable = false)
    @Builder.Default
    private boolean passwordSet = true;

    /** When and with which Privacy Policy version the user gave consent */
    @Column
    private OffsetDateTime privacyAcceptedAt;

    @Column(length = 16)
    private String privacyPolicyVersion;

    /** Last sign-in — the basis for the retention period of inactive profiles */
    @Column
    private OffsetDateTime lastLoginAt;

    /** Account deletion request; the account is deleted after the grace period */
    @Column
    private OffsetDateTime deletionRequestedAt;

    /** An administrator accepted a donation receipt: games run without the Warship page */
    @Column(nullable = false)
    @Builder.Default
    private boolean warshipExempt = false;

    /** Last time the Warship page was shown; it is shown at most once a day */
    @Column
    private OffsetDateTime warshipShownAt;

    /** Profile anonymised: personal data deleted, only numerical statistics remain */
    @Column
    private OffsetDateTime anonymizedAt;

    @CreatedDate
    @Column(nullable = false, updatable = false)
    private OffsetDateTime dateCreated;

    @LastModifiedDate
    @Column(nullable = false)
    private OffsetDateTime lastUpdated;
    
    @Version
    @Column()
    private int version;

}
